import { AppError } from '../../middleware/errorHandler.js';
import { shopsService as defaultShopsService } from '../shops/shops.service.js';
import * as defaultRepo from './bags.repository.js';

function shiftToToday(isoString, now = new Date()) {
  const src = new Date(isoString);
  const shifted = new Date(now);
  shifted.setHours(
    src.getHours(),
    src.getMinutes(),
    src.getSeconds(),
    src.getMilliseconds()
  );
  // If that time already passed today, move forward 1 day so the window stays open
  if (shifted.getTime() <= now.getTime()) {
    shifted.setDate(shifted.getDate() + 1);
  }
  return shifted;
}

function normalizeBagNumbers(bag) {
  if (!bag) return null;
  return {
    ...bag,
    price: Number(bag.price),
    original_value: Number(bag.original_value),
    quantity_left: Number(bag.quantity_left),
  };
}

export function createBagsService(
  repo = defaultRepo,
  shops = defaultShopsService,
  clock = () => new Date()
) {
  async function assertVendorOwnsShop(vendorId, shopId, { requireApproved = false } = {}) {
    const shop = await shops.getShopById(shopId);
    if (shop.owner_id !== vendorId) {
      throw new AppError(403, 'You can only manage bags for your own shop.');
    }
    if (requireApproved && shop.status !== 'approved') {
      throw new AppError(
        403,
        'Your shop must be approved by an admin before listing Surprise Bags.'
      );
    }
    return shop;
  }

  async function createBag(vendorId, input) {
    await assertVendorOwnsShop(vendorId, input.shop_id, { requireApproved: true });

    const created = await repo.createBag({
      shopId: input.shop_id,
      price: input.price,
      originalValue: input.original_value,
      quantityLeft: input.quantity_left,
      pickupStart: input.pickup_start,
      pickupEnd: input.pickup_end,
      allergenNote: input.allergen_note || '',
      safeBy: input.safe_by,
    });
    return normalizeBagNumbers(created);
  }

  async function repeatYesterdayBag(vendorId, { shop_id: shopId, quantity_left: qtyOverride }) {
    await assertVendorOwnsShop(vendorId, shopId, { requireApproved: true });

    const lastBag = await repo.findMostRecentByShopId(shopId);
    if (!lastBag) {
      throw new AppError(404, 'No previous bag found to repeat for this shop.');
    }

    const now = clock();
    const durationMs =
      new Date(lastBag.pickup_end).getTime() - new Date(lastBag.pickup_start).getTime();
    const safeOffsetMs =
      new Date(lastBag.safe_by).getTime() - new Date(lastBag.pickup_start).getTime();

    const newStart = shiftToToday(lastBag.pickup_start, now);
    const newEnd = new Date(newStart.getTime() + Math.max(durationMs, 30 * 60 * 1000));
    const newSafeBy = new Date(newStart.getTime() + Math.max(safeOffsetMs, durationMs));

    const created = await repo.createBag({
      shopId,
      price: Number(lastBag.price),
      originalValue: Number(lastBag.original_value),
      quantityLeft: qtyOverride ?? Math.max(Number(lastBag.quantity_left), 1),
      pickupStart: newStart.toISOString(),
      pickupEnd: newEnd.toISOString(),
      allergenNote: lastBag.allergen_note || '',
      safeBy: newSafeBy.toISOString(),
    });
    return normalizeBagNumbers(created);
  }

  async function getVendorBags(vendorId) {
    const ownedShops = await shops.getShopsByOwner(vendorId);
    if (!ownedShops.length) return [];

    const shopMap = new Map(ownedShops.map((s) => [s.id, s]));
    const bags = await repo.findByShopIds(ownedShops.map((s) => s.id));
    return bags.map((bag) => ({
      ...normalizeBagNumbers(bag),
      shop: shopMap.get(bag.shop_id) || null,
    }));
  }

  async function getNearbyBags({ lat, lng, radiusKm = 10 }) {
    const nearbyShops = await shops.getNearbyApprovedShops({ lat, lng, radiusKm });
    if (!nearbyShops.length) return [];

    const shopMap = new Map(nearbyShops.map((s) => [s.id, s]));
    const nowIso = clock().toISOString();
    const bags = await repo.findActiveByShopIds(
      nearbyShops.map((s) => s.id),
      nowIso
    );

    return bags
      .map((bag) => {
        const shop = shopMap.get(bag.shop_id);
        return {
          ...normalizeBagNumbers(bag),
          shop: shop
            ? {
                id: shop.id,
                name: shop.name,
                address: shop.address,
                latitude: shop.latitude,
                longitude: shop.longitude,
                distance_km: shop.distance_km,
              }
            : null,
        };
      })
      .sort((a, b) => (a.shop?.distance_km ?? 0) - (b.shop?.distance_km ?? 0));
  }

  async function getBagDetails(id, client) {
    const bag = await repo.findById(id, client);
    if (!bag) {
      throw new AppError(404, 'Surprise Bag not found.');
    }
    const shop = await shops.getShopById(bag.shop_id, client);
    return {
      ...normalizeBagNumbers(bag),
      shop: {
        id: shop.id,
        name: shop.name,
        address: shop.address,
        latitude: shop.latitude,
        longitude: shop.longitude,
        status: shop.status,
        owner_id: shop.owner_id,
      },
    };
  }

  async function getBagById(id, client) {
    const bag = await repo.findById(id, client);
    if (!bag) {
      throw new AppError(404, 'Surprise Bag not found.');
    }
    return normalizeBagNumbers(bag);
  }

  async function getBagsByIds(ids, client) {
    const bags = await repo.findByIds(ids, client);
    return bags.map(normalizeBagNumbers);
  }

  async function getBagsByShopIds(shopIds, client) {
    const bags = await repo.findByShopIds(shopIds, client);
    return bags.map(normalizeBagNumbers);
  }

  async function updateBag(vendorId, bagId, input) {
    const existing = await repo.findById(bagId);
    if (!existing) {
      throw new AppError(404, 'Surprise Bag not found.');
    }
    await assertVendorOwnsShop(vendorId, existing.shop_id);

    const nextPrice = input.price ?? Number(existing.price);
    const nextOriginal = input.original_value ?? Number(existing.original_value);
    if (nextOriginal < nextPrice) {
      throw new AppError(400, 'Original value must be at least the selling price.');
    }

    const nextStart = new Date(input.pickup_start ?? existing.pickup_start);
    const nextEnd = new Date(input.pickup_end ?? existing.pickup_end);
    const nextSafe = new Date(input.safe_by ?? existing.safe_by);

    if (nextEnd <= nextStart) {
      throw new AppError(400, 'Pickup end time must be after pickup start time.');
    }
    if (nextSafe < nextStart) {
      throw new AppError(400, 'Safe-by time must be on or after pickup start time.');
    }

    const updates = {};
    if (input.price !== undefined) updates.price = input.price;
    if (input.original_value !== undefined) updates.originalValue = input.original_value;
    if (input.quantity_left !== undefined) updates.quantityLeft = input.quantity_left;
    if (input.pickup_start !== undefined) updates.pickupStart = input.pickup_start;
    if (input.pickup_end !== undefined) updates.pickupEnd = input.pickup_end;
    if (input.allergen_note !== undefined) updates.allergenNote = input.allergen_note;
    if (input.safe_by !== undefined) updates.safeBy = input.safe_by;

    const updated = await repo.updateBag(bagId, updates);
    return normalizeBagNumbers(updated);
  }

  async function deleteBag(vendorId, bagId) {
    const existing = await repo.findById(bagId);
    if (!existing) {
      throw new AppError(404, 'Surprise Bag not found.');
    }
    await assertVendorOwnsShop(vendorId, existing.shop_id);

    try {
      await repo.deleteBag(bagId);
      return { deleted: true, id: bagId };
    } catch (err) {
      if (err?.code === '23503') {
        throw new AppError(
          409,
          'Cannot delete a bag that already has orders. Set quantity to 0 instead.'
        );
      }
      throw err;
    }
  }

  async function reserveBagQuantity(bagId, quantity, client) {
    const bag = await repo.findById(bagId, client);
    if (!bag) {
      throw new AppError(404, 'Surprise Bag not found.');
    }

    const shop = await shops.getShopById(bag.shop_id, client);
    if (shop.status !== 'approved') {
      throw new AppError(400, 'This shop is not accepting orders right now.');
    }

    const nowIso = clock().toISOString();
    const updated = await repo.decrementQuantityAtomic(bagId, quantity, nowIso, client);
    if (!updated) {
      throw new AppError(
        409,
        'Sorry, this bag is sold out or its pickup window has ended.'
      );
    }
    return { bag: normalizeBagNumbers(updated), shop };
  }

  async function releaseBagQuantity(bagId, quantity, client) {
    const updated = await repo.incrementQuantity(bagId, quantity, client);
    return normalizeBagNumbers(updated);
  }

  return {
    createBag,
    repeatYesterdayBag,
    getVendorBags,
    getNearbyBags,
    getBagDetails,
    getBagById,
    getBagsByIds,
    getBagsByShopIds,
    updateBag,
    deleteBag,
    reserveBagQuantity,
    releaseBagQuantity,
  };
}

export const bagsService = createBagsService();
export const {
  createBag,
  repeatYesterdayBag,
  getVendorBags,
  getNearbyBags,
  getBagDetails,
  getBagById,
  getBagsByIds,
  getBagsByShopIds,
  updateBag,
  deleteBag,
  reserveBagQuantity,
  releaseBagQuantity,
} = bagsService;

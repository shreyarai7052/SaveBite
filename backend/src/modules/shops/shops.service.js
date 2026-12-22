import { AppError } from '../../middleware/errorHandler.js';
import * as defaultRepo from './shops.repository.js';

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function createShopsService(repo = defaultRepo) {
  async function registerShop(ownerId, input) {
    return repo.createShop({
      ownerId,
      name: input.name.trim(),
      address: input.address.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      fssaiNumber: input.fssai_number.trim(),
    });
  }

  async function getShopsByOwner(ownerId, client) {
    return repo.findByOwnerId(ownerId, client);
  }

  async function getShopById(id, client) {
    const shop = await repo.findById(id, client);
    if (!shop) {
      throw new AppError(404, 'Shop not found.');
    }
    return shop;
  }

  async function isShopOwnedBy(shopId, ownerId, client) {
    const shop = await repo.findById(shopId, client);
    return Boolean(shop && shop.owner_id === ownerId);
  }

  async function updateShop(id, ownerId, input) {
    const shop = await repo.findById(id);
    if (!shop) {
      throw new AppError(404, 'Shop not found.');
    }
    if (shop.owner_id !== ownerId) {
      throw new AppError(403, 'You can only update your own shop.');
    }

    const updates = {};
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.address !== undefined) updates.address = input.address.trim();
    if (input.latitude !== undefined) updates.latitude = input.latitude;
    if (input.longitude !== undefined) updates.longitude = input.longitude;
    if (input.fssai_number !== undefined) {
      updates.fssaiNumber = input.fssai_number.trim();
    }

    return repo.updateShop(id, updates);
  }

  async function getNearbyApprovedShops({ lat, lng, radiusKm = 10 }, client) {
    const approved = await repo.findApproved(client);
    return approved
      .map((shop) => ({
        ...shop,
        distance_km: haversineKm(lat, lng, shop.latitude, shop.longitude),
      }))
      .filter((shop) => shop.distance_km <= radiusKm)
      .sort((a, b) => a.distance_km - b.distance_km);
  }

  async function getApprovedShopsByIds(ids, client) {
    return repo.findApprovedByIds(ids, client);
  }

  async function listShops({ status } = {}) {
    return repo.findAll({ status });
  }

  async function setShopStatus(id, status) {
    const shop = await repo.findById(id);
    if (!shop) {
      throw new AppError(404, 'Shop not found.');
    }
    return repo.updateShop(id, { status });
  }

  return {
    registerShop,
    getShopsByOwner,
    getShopById,
    isShopOwnedBy,
    updateShop,
    getNearbyApprovedShops,
    getApprovedShopsByIds,
    listShops,
    setShopStatus,
  };
}

export const shopsService = createShopsService();
export const {
  registerShop,
  getShopsByOwner,
  getShopById,
  isShopOwnedBy,
  updateShop,
  getNearbyApprovedShops,
  getApprovedShopsByIds,
  listShops,
  setShopStatus,
} = shopsService;

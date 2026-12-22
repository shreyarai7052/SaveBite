import crypto from 'node:crypto';
import { withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { bagsService as defaultBagsService } from '../bags/bags.service.js';
import { notificationsService as defaultNotificationsService } from '../notifications/notifications.service.js';
import { shopsService as defaultShopsService } from '../shops/shops.service.js';
import * as defaultRepo from './orders.repository.js';

function generatePickupCode() {
  return String(crypto.randomInt(1000, 10000));
}

function sanitizeForCustomer(order) {
  if (!order) return null;
  const showCode = order.status === 'paid' || order.status === 'collected';
  return {
    ...order,
    pickup_code: showCode ? order.pickup_code : null,
  };
}

function sanitizeForVendor(order) {
  if (!order) return null;
  // Never expose raw pickup_code to vendor before collection (vendor must ask customer)
  return {
    ...order,
    pickup_code: order.status === 'collected' ? order.pickup_code : null,
  };
}

export function createOrdersService(
  repo = defaultRepo,
  {
    bags = defaultBagsService,
    shops = defaultShopsService,
    notifications = defaultNotificationsService,
    runInTransaction = withTransaction,
    clock = () => new Date(),
    expiryMinutes = env.reservationExpiryMinutes,
    commissionRate = env.commissionRate,
    refundHandler = null,
  } = {}
) {
  let activeRefundHandler = refundHandler;

  function setRefundHandler(fn) {
    activeRefundHandler = fn;
  }

  async function expireStaleReservations() {
    return runInTransaction(async (tx) => {
      const nowIso = clock().toISOString();
      const expiredOrders = await repo.expireOverdueReservations(nowIso, tx);
      for (const order of expiredOrders) {
        await bags.releaseBagQuantity(order.bag_id, order.quantity, tx);
        if (notifications) {
          await notifications.notifyUser(
            order.user_id,
            'Your unpaid reservation expired after 10 minutes and the bag was released.',
            tx
          );
        }
      }
      return { expiredCount: expiredOrders.length, expiredOrders };
    });
  }

  async function reserveOrder(userId, { bag_id: bagId, quantity }) {
    // Release any overdue reservations first so available stock is up-to-date
    await expireStaleReservations();

    return runInTransaction(async (tx) => {
      const { bag, shop } = await bags.reserveBagQuantity(bagId, quantity, tx);
      const expiresAt = new Date(
        clock().getTime() + expiryMinutes * 60 * 1000
      ).toISOString();
      const pickupCode = generatePickupCode();

      const order = await repo.createOrder(
        {
          userId,
          bagId,
          quantity,
          pickupCode,
          expiresAt,
        },
        tx
      );

      const amount = Math.round(Number(bag.price) * quantity * 100) / 100;
      return {
        ...sanitizeForCustomer(order),
        amount,
        bag: {
          id: bag.id,
          price: bag.price,
          original_value: bag.original_value,
          pickup_start: bag.pickup_start,
          pickup_end: bag.pickup_end,
          allergen_note: bag.allergen_note,
          safe_by: bag.safe_by,
        },
        shop: {
          id: shop.id,
          name: shop.name,
          address: shop.address,
        },
      };
    });
  }

  async function enrichOrders(orders, sanitizer) {
    if (!orders.length) return [];
    const bagIds = [...new Set(orders.map((o) => o.bag_id))];
    const bagsList = await bags.getBagsByIds(bagIds);
    const bagMap = new Map(bagsList.map((b) => [b.id, b]));

    const shopMap = new Map();
    const shopIds = [...new Set(bagsList.map((b) => b.shop_id))];
    for (const shopId of shopIds) {
      try {
        shopMap.set(shopId, await shops.getShopById(shopId));
      } catch {
        // Ignore missing shop metadata in display enrichment
      }
    }

    return orders.map((order) => {
      const bag = bagMap.get(order.bag_id) || null;
      const shop = bag ? shopMap.get(bag.shop_id) || null : null;
      const amount = bag
        ? Math.round(Number(bag.price) * Number(order.quantity) * 100) / 100
        : null;
      const base = sanitizer ? sanitizer(order) : order;
      return {
        ...base,
        amount,
        bag: bag
          ? {
              id: bag.id,
              shop_id: bag.shop_id,
              price: bag.price,
              original_value: bag.original_value,
              pickup_start: bag.pickup_start,
              pickup_end: bag.pickup_end,
              allergen_note: bag.allergen_note,
              safe_by: bag.safe_by,
            }
          : null,
        shop: shop
          ? {
              id: shop.id,
              name: shop.name,
              address: shop.address,
              latitude: shop.latitude,
              longitude: shop.longitude,
            }
          : null,
      };
    });
  }

  async function getMyOrders(userId) {
    await expireStaleReservations();
    const orders = await repo.findByUserId(userId);
    return enrichOrders(orders, sanitizeForCustomer);
  }

  async function getOrderById(orderId, requester) {
    const order = await repo.findById(orderId);
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }

    if (requester.role === 'admin') {
      const [enriched] = await enrichOrders([order], null);
      return enriched;
    }

    if (order.user_id === requester.id) {
      const [enriched] = await enrichOrders([order], sanitizeForCustomer);
      return enriched;
    }

    if (requester.role === 'vendor') {
      const bag = await bags.getBagById(order.bag_id);
      const owns = await shops.isShopOwnedBy(bag.shop_id, requester.id);
      if (owns) {
        const [enriched] = await enrichOrders([order], sanitizeForVendor);
        return enriched;
      }
    }

    throw new AppError(403, 'You do not have access to this order.');
  }

  async function getOrderForPayment(orderId, client) {
    const order = await repo.findById(orderId, client);
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    const bag = await bags.getBagById(order.bag_id, client);
    const shop = await shops.getShopById(bag.shop_id, client);
    const amount = Math.round(Number(bag.price) * Number(order.quantity) * 100) / 100;
    return { order, bag, shop, amount };
  }

  async function markOrderPaid(orderId, client) {
    const nowIso = clock().toISOString();
    const updated = await repo.markPaidAtomic(orderId, nowIso, client);
    if (!updated) {
      throw new AppError(
        409,
        'This reservation has expired or is already paid.'
      );
    }
    return updated;
  }

  async function markOrderRefunded(orderId, client) {
    const updated = await repo.markRefundedAtomic(orderId, client);
    if (!updated) {
      throw new AppError(409, 'Only paid orders can be refunded.');
    }
    return updated;
  }

  async function getVendorOrders(vendorId) {
    await expireStaleReservations();
    const ownedShops = await shops.getShopsByOwner(vendorId);
    if (!ownedShops.length) return [];

    const bagsList = await bags.getBagsByShopIds(ownedShops.map((s) => s.id));
    if (!bagsList.length) return [];

    const orders = await repo.findByBagIds(bagsList.map((b) => b.id));
    return enrichOrders(orders, sanitizeForVendor);
  }

  async function verifyPickupCode(vendorId, { shop_id: shopId, pickup_code: pickupCode }) {
    const owns = await shops.isShopOwnedBy(shopId, vendorId);
    if (!owns) {
      throw new AppError(403, 'You can only verify pickup codes at your own shop.');
    }

    const shopBags = await bags.getBagsByShopIds([shopId]);
    const bagIds = shopBags.map((b) => b.id);

    const collected = await repo.markCollectedByCodeAtomic(bagIds, pickupCode);
    if (!collected) {
      throw new AppError(
        400,
        'Invalid pickup code, wrong shop, or already collected.'
      );
    }

    if (notifications) {
      await notifications.notifyUser(
        collected.user_id,
        'Enjoy your Surprise Bag! Your order has been marked collected.'
      );
    }

    return collected;
  }

  async function cancelOrderByVendor(vendorId, orderId) {
    const order = await repo.findById(orderId);
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    const bag = await bags.getBagById(order.bag_id);
    const owns = await shops.isShopOwnedBy(bag.shop_id, vendorId);
    if (!owns) {
      throw new AppError(403, 'You can only cancel orders for your own shop.');
    }

    if (order.status === 'paid') {
      if (!activeRefundHandler) {
        throw new AppError(500, 'Refund service is not configured.');
      }
      return activeRefundHandler(order.id, 'Cancelled by shop');
    }

    if (order.status === 'reserved') {
      return runInTransaction(async (tx) => {
        const expired = await repo.markExpiredByIdAtomic(order.id, tx);
        if (!expired) {
          throw new AppError(409, 'Order can no longer be cancelled.');
        }
        await bags.releaseBagQuantity(order.bag_id, order.quantity, tx);
        if (notifications) {
          await notifications.notifyUser(
            order.user_id,
            'Your reservation was cancelled by the shop.',
            tx
          );
        }
        return expired;
      });
    }

    throw new AppError(409, `Cannot cancel an order with status '${order.status}'.`);
  }

  async function getVendorEarnings(vendorId) {
    const ownedShops = await shops.getShopsByOwner(vendorId);
    if (!ownedShops.length) {
      return {
        paid_orders: 0,
        collected_orders: 0,
        refunded_orders: 0,
        gross_sales: 0,
        commission: 0,
        net_earnings: 0,
      };
    }

    const bagsList = await bags.getBagsByShopIds(ownedShops.map((s) => s.id));
    if (!bagsList.length) {
      return {
        paid_orders: 0,
        collected_orders: 0,
        refunded_orders: 0,
        gross_sales: 0,
        commission: 0,
        net_earnings: 0,
      };
    }

    const bagMap = new Map(bagsList.map((b) => [b.id, b]));
    const orders = await repo.findByBagIds(bagsList.map((b) => b.id));

    let paidOrders = 0;
    let collectedOrders = 0;
    let refundedOrders = 0;
    let grossSales = 0;

    for (const order of orders) {
      const bag = bagMap.get(order.bag_id);
      const amount = bag ? Number(bag.price) * Number(order.quantity) : 0;
      if (order.status === 'paid') {
        paidOrders += 1;
        grossSales += amount;
      } else if (order.status === 'collected') {
        collectedOrders += 1;
        grossSales += amount;
      } else if (order.status === 'refunded') {
        refundedOrders += 1;
      }
    }

    grossSales = Math.round(grossSales * 100) / 100;
    const commission = Math.round(grossSales * commissionRate * 100) / 100;
    const netEarnings = Math.round((grossSales - commission) * 100) / 100;

    return {
      paid_orders: paidOrders,
      collected_orders: collectedOrders,
      refunded_orders: refundedOrders,
      gross_sales: grossSales,
      commission,
      net_earnings: netEarnings,
    };
  }

  async function listAllOrders() {
    const orders = await repo.findAll();
    return enrichOrders(orders, null);
  }

  return {
    setRefundHandler,
    expireStaleReservations,
    reserveOrder,
    getMyOrders,
    getOrderById,
    getOrderForPayment,
    markOrderPaid,
    markOrderRefunded,
    getVendorOrders,
    verifyPickupCode,
    cancelOrderByVendor,
    getVendorEarnings,
    listAllOrders,
  };
}

export const ordersService = createOrdersService();
export const {
  setRefundHandler,
  expireStaleReservations,
  reserveOrder,
  getMyOrders,
  getOrderById,
  getOrderForPayment,
  markOrderPaid,
  markOrderRefunded,
  getVendorOrders,
  verifyPickupCode,
  cancelOrderByVendor,
  getVendorEarnings,
  listAllOrders,
} = ordersService;

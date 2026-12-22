import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { shopsService as defaultShopsService } from './shops.service.js';
import {
  adminListShopsQuerySchema,
  createShopSchema,
  nearbyShopsQuerySchema,
  updateShopSchema,
  updateShopStatusSchema,
} from './shops.validation.js';

export function createShopsRouter(service = defaultShopsService) {
  const router = Router();

  // Public: list approved nearby shops
  router.get(
    '/shops/nearby',
    validate(nearbyShopsQuerySchema, 'query'),
    async (req, res, next) => {
      try {
        const shops = await service.getNearbyApprovedShops(req.query);
        res.status(200).json({ shops });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: view own shops
  router.get(
    '/shops/me',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const shops = await service.getShopsByOwner(req.user.id);
        res.status(200).json({ shops });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: register a new shop (starts as pending)
  router.post(
    '/shops',
    authenticate,
    requireRole('vendor'),
    validate(createShopSchema),
    async (req, res, next) => {
      try {
        const shop = await service.registerShop(req.user.id, req.body);
        res.status(201).json({ shop });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: update own shop details
  router.patch(
    '/shops/:id',
    authenticate,
    requireRole('vendor'),
    validate(updateShopSchema),
    async (req, res, next) => {
      try {
        const shop = await service.updateShop(
          req.params.id,
          req.user.id,
          req.body
        );
        res.status(200).json({ shop });
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin: list shops by status
  router.get(
    '/admin/shops',
    authenticate,
    requireRole('admin'),
    validate(adminListShopsQuerySchema, 'query'),
    async (req, res, next) => {
      try {
        const shops = await service.listShops(req.query);
        res.status(200).json({ shops });
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin: approve or reject a shop
  router.patch(
    '/admin/shops/:id/status',
    authenticate,
    requireRole('admin'),
    validate(updateShopStatusSchema),
    async (req, res, next) => {
      try {
        const shop = await service.setShopStatus(req.params.id, req.body.status);
        res.status(200).json({ shop });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

export default createShopsRouter();

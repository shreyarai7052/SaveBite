import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { bagsService as defaultBagsService } from './bags.service.js';
import {
  createBagSchema,
  nearbyBagsQuerySchema,
  repeatYesterdaySchema,
  updateBagSchema,
} from './bags.validation.js';

export function createBagsRouter(service = defaultBagsService) {
  const router = Router();

  // Public: list active nearby bags (hides expired / sold-out / unapproved)
  router.get(
    '/bags/nearby',
    validate(nearbyBagsQuerySchema, 'query'),
    async (req, res, next) => {
      try {
        const bags = await service.getNearbyBags(req.query);
        res.status(200).json({ bags });
      } catch (err) {
        next(err);
      }
    }
  );

  // Public: bag details with shop info & allergen note
  router.get('/bags/:id', async (req, res, next) => {
    try {
      const bag = await service.getBagDetails(req.params.id);
      res.status(200).json({ bag });
    } catch (err) {
      next(err);
    }
  });

  // Vendor: list own bags
  router.get(
    '/vendor/bags',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const bags = await service.getVendorBags(req.user.id);
        res.status(200).json({ bags });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: add a bag
  router.post(
    '/vendor/bags',
    authenticate,
    requireRole('vendor'),
    validate(createBagSchema),
    async (req, res, next) => {
      try {
        const bag = await service.createBag(req.user.id, req.body);
        res.status(201).json({ bag });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: repeat yesterday's bag in one tap
  router.post(
    '/vendor/bags/repeat-yesterday',
    authenticate,
    requireRole('vendor'),
    validate(repeatYesterdaySchema),
    async (req, res, next) => {
      try {
        const bag = await service.repeatYesterdayBag(req.user.id, req.body);
        res.status(201).json({ bag });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: update bag
  router.patch(
    '/vendor/bags/:id',
    authenticate,
    requireRole('vendor'),
    validate(updateBagSchema),
    async (req, res, next) => {
      try {
        const bag = await service.updateBag(
          req.user.id,
          req.params.id,
          req.body
        );
        res.status(200).json({ bag });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: delete bag
  router.delete(
    '/vendor/bags/:id',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const result = await service.deleteBag(req.user.id, req.params.id);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

export default createBagsRouter();

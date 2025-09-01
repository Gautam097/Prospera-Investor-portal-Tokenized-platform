import express from 'express';

const router = express.Router();

import * as AssetsController from '../../../controllers/assets/assets.controller.js';

// GET ROUTES
router.route('/crypto/supported-assets').get(AssetsController.getAllAssetsAndNetworks);

// POST ROUTES

// PUT ROUTES
router.route('/crypto/supported-assets').put(AssetsController.updateTokenActiveState);

// DELETE ROUTES
export default router;

import express from 'express';

const router = express.Router();

import * as AssetsController from '../../../controllers/assets/assets.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/fiat-currency/add').post(AssetsController.addFiatCurrency);

// GET ROUTES
router.route('/crypto/supported-assets').get(AssetsController.getAllAssetsAndNetworks);
router.route('/fiat-currency/supported-assets').get(AssetsController.getAllSupportedCurrencies);

router.route('/pusd/conversion').get(userAuth, AssetsController.getConvertTokenConversion);

// PUT ROUTES
router.route('/crypto/supported-assets').put(AssetsController.updateTokenActiveState);

// DELETE ROUTES
export default router;

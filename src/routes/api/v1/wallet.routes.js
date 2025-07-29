import express from 'express';

const router = express.Router();

import * as WalletController from '../../../controllers/wallet/wallet.controller.js';

// POST ROUTES
router.route('/addSupportedCurrency').post(WalletController.addSupportedCurrency);

// GET ROUTES

// POST ROUTES

// DELETE ROUTES

export default router;

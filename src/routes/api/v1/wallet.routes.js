import express from 'express';

const router = express.Router();

import * as WalletController from '../../../controllers/wallet/wallet.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/seedWalletForUser').post(userAuth, WalletController.seedWalletForUser);

// GET ROUTES
router.route('/').get(userAuth, WalletController.getUserWalletDetails);
router.route('/transactions').get(userAuth, WalletController.getUserRecentWalletTransactions);

// POST ROUTES

// DELETE ROUTES

export default router;

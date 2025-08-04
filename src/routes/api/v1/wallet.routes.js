import express from 'express';

const router = express.Router();

import * as WalletController from '../../../controllers/wallet/wallet.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/fireblock/callback').post(WalletController.fireblocksWebhook);
router.route('/seedWalletForUser').post(userAuth, WalletController.seedWalletForUser);
router.route('/addWalletMoneyBankTransfer').post(userAuth, WalletController.addWalletMoneyBankTransfer);
router.route('/confirmBankTransfer').post(userAuth, WalletController.confirmBankTransfer);

// GET ROUTES
router.route('/getSupportedAssetsAndNetworks').get(userAuth, WalletController.getSupportedAssetsAndNetworks);
router.route('/getReceivingAddress').get(userAuth, WalletController.getReceivingAddress);
router.route('/').get(userAuth, WalletController.getUserWalletDetails);
router.route('/transactions').get(userAuth, WalletController.getUserRecentWalletTransactions);

// POST ROUTES

// DELETE ROUTES

export default router;

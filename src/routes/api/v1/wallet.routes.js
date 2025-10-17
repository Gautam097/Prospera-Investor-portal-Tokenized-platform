import express from 'express';

const router = express.Router();

import * as WalletController from '../../../controllers/wallet/wallet.controller.js';
import userAuth, { isUserFreezed } from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/fireblock/callback').post(WalletController.fireblockCryptoWebhook);
router.route('/seedWalletForUser').post( WalletController.seedWalletForUser);
router.route('/fiat/bank-transfer').post(userAuth, isUserFreezed, WalletController.addFiatMoneyFromBankTransfer);
router.route('/fiat/card').post(userAuth, isUserFreezed, WalletController.addFiatMoneyFromCard);
router.route('/fiat-transfer/complete').post(userAuth, WalletController.confirmBankTransfer);

router.route('/receive-address').post(userAuth, WalletController.getReceivingAddress);

// GET ROUTES
router.route('/supported-assets').get(userAuth, WalletController.getSupportedAssetsAndNetworks);
router.route('/getcryptoAssets').get(WalletController.getcryptoAssets);
router.route('/').get(userAuth, WalletController.getUserWalletDetails);
router.route('/transactions').get(userAuth, WalletController.getUserRecentWalletTransactions);
router.route('/transactions/download').get(userAuth, WalletController.downloadUserWalletTransactionsCsv);
router.route('/crypto/transactions/:transactionId').get(userAuth, WalletController.getCryptoTransactionDetailsById);
router.route('/fiat/transactions/:transactionId').get(userAuth, WalletController.getFiatTransactionDetailsById);

// POST ROUTES

// DELETE ROUTES

export default router;
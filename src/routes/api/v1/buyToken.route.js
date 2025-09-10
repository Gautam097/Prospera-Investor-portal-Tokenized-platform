import express from 'express';
const router = express.Router();
import * as buyTokenController from '../../../controllers/buyToken/buyToken.controller.js';
import userAuth from '../../../middleware/user.auth.js';

router.route('/transaction/download').get(userAuth, buyTokenController.exportBuyTokenTransaction);
router.route('/wallet').get(userAuth, buyTokenController.getUserAvailableTokens);
router.route('/transactions').post(userAuth, buyTokenController.listTokenPurchases);
router.route('/receipt/:purchaseId').get(userAuth, buyTokenController.downloadPurchaseReceipt);
router.route('/convert-token-usd').get(userAuth, buyTokenController.convertTokenToUSD);

router.route("/initiate").post(userAuth, buyTokenController.initiateBuyToken);
router.route("/confirm-purchase/crypto").post(userAuth, buyTokenController.buyTokenCrypto);
router.route("/confirm-purchase/fiat").post(userAuth, buyTokenController.buyTokenFiat);

export default router;
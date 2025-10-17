import express from 'express';
const router = express.Router();
import * as buyTokenController from '../../../controllers/buyToken/buyToken.controller.js';
import userAuth, { isUserFreezed } from '../../../middleware/user.auth.js';

router.route('/transaction/download').get(userAuth, buyTokenController.exportBuyTokenTransaction);
router.route('/wallet').get(userAuth, buyTokenController.getUserAvailableTokens);
router.route('/transactions').post(userAuth, buyTokenController.listTokenPurchases);
router.route('/receipt/:purchaseId').get(userAuth, buyTokenController.downloadPurchaseReceipt);
router.route('/convert-token-usd').get( buyTokenController.convertTokenToUSDV2);

router.route("/initiate").post(userAuth, isUserFreezed, buyTokenController.initiateBuyToken);
router.route("/confirm-purchase/crypto").post(userAuth, isUserFreezed, buyTokenController.buyTokenCrypto);
router.route("/confirm-purchase/fiat").post(userAuth, isUserFreezed, buyTokenController.buyTokenFiat);

export default router;
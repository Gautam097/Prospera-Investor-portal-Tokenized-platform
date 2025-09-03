import express from 'express';
const router = express.Router();
import * as buyTokenController from '../../../controllers/buyToken/buyToken.controller.js';
import userAuth from '../../../middleware/user.auth.js';

router.route('/transaction/download').get(userAuth, buyTokenController.exportBuyTokenTransaction);
router.route('/wallet').get(userAuth, buyTokenController.getUserAvailableTokens);

export default router;
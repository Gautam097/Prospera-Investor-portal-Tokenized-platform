import express from 'express';

const router = express.Router();

import * as WithdrawController from '../../../controllers/withdraw/withdraw.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/prospera-trns/request').post(userAuth, WithdrawController.initiateProsperaTransfer);
router.route('/prospera-trns/verify-email').post(userAuth, WithdrawController.verifyProsperaTransferEmailOtp);
router.route('/prospera-trns/verify-mfa').post(userAuth, WithdrawController.verifyProsperaTransferMfa);
router.route('/resend-email-otp').post(userAuth, WithdrawController.resendProsperaTransferEmailOtp);
router.route('/prospera-trns/request-complete').post(userAuth, WithdrawController.approveProsperaTransferRequest);

// GET ROUTES

// POST ROUTES

// DELETE ROUTES

export default router;

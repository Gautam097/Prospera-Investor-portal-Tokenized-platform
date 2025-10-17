import express from 'express';

const router = express.Router();

import * as WithdrawController from '../../../controllers/withdraw/withdraw.controller.js';
import userAuth, { isUserFreezed } from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/prospera-trns/request').post(userAuth, WithdrawController.initiateProsperaTransfer);
router.route('/verify-email').post(userAuth, WithdrawController.verifyWithdrawalEmailOtp);
router.route('/verify-mfa').post(userAuth, WithdrawController.verifyWithdrawalMfa);
router.route('/resend-email-otp').post(userAuth, WithdrawController.resendWithdrawalEmailOtp);
router.route('/prospera-trns/request-complete').post(userAuth, WithdrawController.approveProsperaTransferRequest);

router.route('/crypto/request').post(userAuth, isUserFreezed, WithdrawController.initiateCryptoWithdrawal);
router.route('/crypto/request-complete').post(userAuth, WithdrawController.approveCryptoWithdrawalRequest);

router.route('/crypto/convert/request').post(userAuth, WithdrawController.initiateCryptoConvertRequest);

router.route('/crypto/request-cancel').post(userAuth, WithdrawController.cancelCryptoWithdrawalRequest);
router.route('/fiat/request-cancel').post(userAuth, WithdrawController.cancelFiatWithdrawalRequest);

router.route('/fiat/bank-transfer/request').post(userAuth, isUserFreezed, WithdrawController.initiateFiatWithdrawalBankTransfer);
router.route('/fiat/verify-email').post(userAuth, WithdrawController.verifyFiatWithdrawalEmailOtp);
router.route('/fiat/resend-email-otp').post(userAuth, WithdrawController.resendFiatWithdrawalOtp);
router.route('/fiat/verify-mfa').post(userAuth, WithdrawController.verifyFiatWithdrawalMfa);
router.route('/fiat/request-complete').post(userAuth, WithdrawController.approveFiatWithdrawalRequest);

router.route('/fiat/card/request').post(userAuth, isUserFreezed, WithdrawController.initiateFiatWithdrawalCard);
router.route('/pdf').get(WithdrawController.getPurchasePDF);

// GET ROUTES
router.route('/requests').get(userAuth, WithdrawController.getAllWithdrawRequests);
router.route('/transcations').get(userAuth, WithdrawController.getUserWithdrawRequests);

// POST ROUTES

// DELETE ROUTES

export default router;

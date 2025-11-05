import express from 'express';

const router = express.Router();

import userAuth from '../../../middleware/user.auth.js';
import * as UserController from '../../../controllers/users/users.controller.js';

// POST ROUTES
router.route('/inviteUserTozoho').get(UserController.listZohoTickets);
router.route('/password/reset/initiate').post(userAuth, UserController.resetPassword);
router.route('/password/reset/resend-otp').post(userAuth, UserController.resendotpForResetPassword);
router.route('/password/reset/verify').post(userAuth, UserController.verifyOtpAndUpdatePassword);
router.route('/update/email/resend-otp').post(userAuth, UserController.resendotpForResetEmail);
router.route('/update/mfa/resend-otp').post(userAuth, UserController.resendotpForResetMfa);
router.route('/update/phone-number/resend-otp').post(userAuth, UserController.resendotpForResetPhoneNumber);


// GET ROUTES
router.route('/checktranscation').get(UserController.checktranscation);
router.route('/').get(userAuth, UserController.getUser);
router.route('/assets/details').get(userAuth, UserController.getUserDashboardDetail);

// PUT ROUTES
router.route('/update/onboarding-questionnaire').put(userAuth, UserController.updateOnboardingQuestionnaire);

router.route('/update/personal-info').put(userAuth, UserController.updateUserPersonalInfo);

router.route('/update/email/verify-mfa').put(userAuth, UserController.verifyCurrentMfaForEmailChange);
router.route('/update/email/send-otp').put(userAuth, UserController.initiateNewEmailOtp);
router.route('/update/email/verify-otp').put(userAuth, UserController.confirmNewEmail);

router.route('/update/phone-number/verify-mfa').put(userAuth, UserController.verifyCurrentMfaForPhoneNumberChange);
router.route('/update/phone-number/send-otp').put(userAuth, UserController.initiateNewPhoneNumberOtp);
router.route('/update/phone-number/verify-otp').put(userAuth, UserController.confirmNewPhoneNumber);

router.route('/update/mfa/init').put(userAuth, UserController.sendMfaOtp);
router.route('/update/mfa/verify-otp').put(userAuth, UserController.updateUserMfa);
router.route('/update/mfa/verify-mfa').put(userAuth, UserController.verifyAndSaveMfa);

// DELETE ROUTES

export default router;

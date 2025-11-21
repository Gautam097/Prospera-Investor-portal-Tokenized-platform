import express from 'express';
import * as AuthController from '../../../controllers/auth/auth.controller.js';
import passport from 'passport';
import userAuth from '../../../middleware/user.auth.js';

const router = express.Router();

// POST ROUTES
router.route('/register/init').post(AuthController.registerInit);
router.route('/register/init/contact-info').put(AuthController.registerInitContactinfo);
router.route('/register/email/resend-otp').post(AuthController.resendRegisterEmailOtp);
router.route('/register/phone/resend-otp').post(AuthController.resendRegisterPhoneOtp);
router.route('/register/email/verify-otp').post(AuthController.verifyRegisterEmailOtp);
router.route('/register/phone/verify-otp').post(AuthController.verifyRegisterPhoneOtp);
router.route('/register/security-questions').post(AuthController.submitSecurityQuestions);
router.route('/register/mfa-complete').post(AuthController.completeMfa);
router.route('/register/complete').post(AuthController.submitOnboardingQuestionnaireAndRegister);

router.route('/kyc/start').get(userAuth, AuthController.startKycRedirect);
router.route('/kyc/callback').post(AuthController.handleSumsubWebhook);
router.route('/kyc/:applicantId').post(AuthController.getApplicantInfom);

router.route('/login/init').post(AuthController.loginInit);
router.route('/login/resend-otp').post(AuthController.resendLoginOtp);
router.route('/login/verify-otp').post(AuthController.verifyLoginOtp);
router.route('/login/mfa-verify').post(AuthController.verifyMfaAndLogin);

router.route('/forgot-password/init').post(AuthController.forgotPasswordInit);
router.route('/forgot-password/resend-otp').post(AuthController.resendForgotPasswordOtp);
router.route('/forgot-password/verify-otp').post(AuthController.verifyForgotPasswordOtp);
router.route('/forgot-password/reset').post(AuthController.resetPassword);
router.route('/UserRegistrationCheck').post(AuthController.UserRegistrationCheck);
router.route('/UserLoginChecks').post(AuthController.UserLoginChecks);
router.route('/UserEditChecks').post(AuthController.UserEditChecks);

// GET ROUTES
router.route('/register/security-questions').get(AuthController.getSecurityQuestionsForRegisteration);
router.route('/verify/:username').get(AuthController.checkUsername);
router.route('/validate-invite/:inviteToken').get(AuthController.validateAndGetUserDetailByInviteToken);

router.route('/refresh-token').get(AuthController.refreshAccessToken);

router.route('/sessions').get(userAuth, AuthController.getUserSessions);

router.route('/google').get(passport.authenticate('google', { scope: ['profile', 'email'] }));
router.route('/google/callback').get(passport.authenticate('google', { session: false, failureRedirect: '/' }), AuthController.handleGoogleCallback);

// PUT ROUTES

// DELETE ROUTES
router.route('/sessions/remove').delete(userAuth, AuthController.removeUserSession);
router.route('/sessions/remove-others').delete(userAuth, AuthController.logoutAllOtherSessions);

export default router;

import express from 'express';
import * as AuthController from '../../../controllers/auth/auth.controller.js';
import passport from 'passport';

const router = express.Router();

// POST ROUTES
router.route('/registerInit').post(AuthController.registerInit);
router.route('/verifyRegisterOtp').post(AuthController.verifyRegisterOtp);
router.route('/submitSecurityQuestions').post(AuthController.submitSecurityQuestions);
router.route('/completeMfa').post(AuthController.completeMfa);
router
    .route('/onboardingQuestionnaire')
    .post(AuthController.submitOnboardingQuestionnaireAndRegister);
router.route('/loginInit').post(AuthController.loginInit);
router.route('/verifyLoginOtp').post(AuthController.verifyLoginOtp);
router.route('/verifyMfaAndLogin').post(AuthController.verifyMfaAndLogin);
router.route('/forgotPasswordInit').post(AuthController.forgotPasswordInit);
router.route('/verifyForgotPasswordOtp').post(AuthController.verifyForgotPasswordOtp);
router.route('/resetPassword').post(AuthController.resetPassword);

// GET ROUTES
router.route('/getSecurityQuestions').get(AuthController.getSecurityQuestionsForRegisteration);
router.route('/refreshAccessToken').get(AuthController.refreshAccessToken);
router.route('/google').get(passport.authenticate('google', { scope: ['profile', 'email'] }));
router
    .route('/google/callback')
    .get(
        passport.authenticate('google', { session: false, failureRedirect: '/' }),
        AuthController.handleGoogleCallback
    );

// PUT ROUTES

// PUT ROUTES

export default router;

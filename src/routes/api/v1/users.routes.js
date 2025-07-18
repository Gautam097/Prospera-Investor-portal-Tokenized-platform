import express from 'express';

const router = express.Router();

// TODO: Import user controllers
import userAuth from '../../../middleware/user.auth.js';
import * as UserController from '../../../controllers/users/users.controller.js';

// POST ROUTES
router.route('/password/reset/initiate').post(userAuth, UserController.resetPassword);
router.route('/password/reset/verify').post(userAuth, UserController.verifyOtpAndUpdatePassword);

router.route('/update/personal-info').post(userAuth, UserController.updateUserPersonalInfo);

// GET ROUTES
router.route('/').get(userAuth, UserController.getUser);

// PUT ROUTES

// DELETE ROUTES

export default router;

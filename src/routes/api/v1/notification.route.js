import express from 'express';

const router = express.Router();

import userAuth from '../../../middleware/user.auth.js';
import * as UserController from '../../../controllers/notifications/notifications.controller.js';

// POST ROUTES
router.route('/add').post(userAuth, UserController.getNotificationSettings);
router.route('/update').put(userAuth, UserController.updateNotificationSettings);
router.route('/list').get(userAuth, UserController.getByIdNotification);


export default router;

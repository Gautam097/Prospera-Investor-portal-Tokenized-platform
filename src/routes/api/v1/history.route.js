import express from 'express';

const router = express.Router();

import userAuth from '../../../middleware/user.auth.js';
import * as UserController from '../../../controllers/history/history.controller.js';

// POST ROUTES
router.route('/list').post(userAuth, UserController.getHistorylimit);
router.route('/details/:historyId').get(userAuth, UserController.getUserHistoryDetail);
router.route('/download').get(userAuth, UserController.exportTransactionData);
router.route('/browser').get(userAuth, UserController.getDevice);
router.route('/logout').get(userAuth, UserController.logout);


export default router;

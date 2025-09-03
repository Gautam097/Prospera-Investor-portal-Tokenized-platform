import express from 'express';

const router = express.Router();

import userAuth from '../../../middleware/user.auth.js';
import * as UserController from '../../../controllers/history/history.controller.js';

// POST ROUTES
router.route('/list').post(userAuth, UserController.getHistorylimit);
router.route('/list').get(userAuth, UserController.getByIdHistory);
router.route('/detail/:historyId').get(userAuth, UserController.getUserHistoryDetail);

router.route('/logs').get(userAuth, UserController.getUsersLogs);
router.route('/download').get(userAuth, UserController.exportTransactionData);
router.route('/browser').get(userAuth, UserController.getDevice);


export default router;

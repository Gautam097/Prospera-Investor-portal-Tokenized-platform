import express from 'express';

const router = express.Router();

import * as StakeController from '../../../controllers/stake/stake.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/create').post(userAuth, StakeController.createStakingForUser);

// GET ROUTES
router.route('/list').get(userAuth, StakeController.getUserStakingsWithFilter);
router.route('/detail/:stakeId').get(userAuth, StakeController.getUserStakeDetails);
router.route('/download').get(userAuth, StakeController.exportStakeData);
router.route('/earlyWithdrawal').get(userAuth, StakeController.proceedWithEarlyWithdrawal);

// DELETE ROUTES

export default router;
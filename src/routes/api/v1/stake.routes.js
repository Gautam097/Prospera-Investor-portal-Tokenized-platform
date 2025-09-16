import express from 'express';

const router = express.Router();

import * as StakeController from '../../../controllers/stake/stake.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/create').post(userAuth, StakeController.createStakingForUser);
router.route('/stimulate').post(userAuth, StakeController.simulateStakingForUser);

// GET ROUTES
router.route('/list').post(userAuth, StakeController.listStakings);
router.route('/detail/:stakeId').get(userAuth, StakeController.getUserStakeDetails);
router.route('/download').get(userAuth, StakeController.exportStakeData);
router.route('/earlyWithdrawal/:stakeId').get(userAuth, StakeController.proceedWithEarlyWithdrawal);
router.route('/revenue').get(userAuth, StakeController.revenue);
router.route('/dashboard/yield').get(userAuth, StakeController.stakeDashboardYield);

// DELETE ROUTES

export default router;
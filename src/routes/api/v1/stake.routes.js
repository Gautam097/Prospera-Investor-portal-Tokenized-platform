import express from 'express';

const router = express.Router();

import * as StakeController from '../../../controllers/stake/stake.controller.js';
import userAuth, { isUserFreezed } from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/create').post(userAuth, isUserFreezed, StakeController.createStakingForUser);
router.route('/stimulate').post(userAuth, isUserFreezed, StakeController.simulateStakingForUser);

router.route('/earlyWithdrawal/request/:stakeId').get(userAuth, isUserFreezed, StakeController.proceedWithEarlyWithdrawalStart);
router.route('/verify-email').post(userAuth, StakeController.verifyEarlyWithdrawalEmailOtp);
router.route('/verify-mfa').post(userAuth, StakeController.verifyEarlyWithdrawalMfa);
router.route('/resend-email-otp').post(userAuth, StakeController.resendEarlyWithdrawalEmailOtp);

// GET ROUTES
router.route('/progress').get(userAuth, StakeController.getUserStakesProgress);
router.route('/list').post(userAuth, StakeController.listStakings);
router.route('/detail/:stakeId').get(userAuth, StakeController.getUserStakeDetails);
router.route('/download').get(userAuth, StakeController.exportStakeData);
router.route('/earlyWithdrawal').post(userAuth, isUserFreezed, StakeController.proceedWithEarlyWithdrawal);
router.route('/revenue').get(userAuth, StakeController.revenue);
router.route('/options').get(StakeController.getStakingOptions);
router.route('/dashboard/yield').get(userAuth, StakeController.stakeDashboardYield);

// DELETE ROUTES

export default router;
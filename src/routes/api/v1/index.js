import express from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './users.routes.js';
import securityQuestionsRoutes from './securityQuestion.routes.js';
import awsRoutes from './aws.routes.js';
import walletRoutes from './wallet.routes.js';
import paymentMethodRoutes from './paymentMethod.routes.js';
import stakeRoutes from './stake.routes.js';
import adminRoutes from './admin.routes.js';
import publicPortalRoutes from './public-portal.routes.js';
import notificationRoutes from './notification.route.js';
import historyRoutes from './history.route.js';
import buyToken from './buyToken.route.js';
import withdrawRoutes from './withdraw.routes.js';
import assetsRoutes from './assets.routes.js';
import webhooksRoutes from './webhooks.routes.js';
import supportRoutes from './support.routes.js';


const router = express.Router();

// Use routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/security-questions', securityQuestionsRoutes);
router.use('/uploads', awsRoutes);
router.use('/wallet', walletRoutes);
router.use('/payment', paymentMethodRoutes);
router.use('/stake', stakeRoutes);
router.use('/admin', adminRoutes);
router.use('/public-portal', publicPortalRoutes);
router.use('/notification', notificationRoutes);
router.use('/history', historyRoutes);
router.use('/buytoken', buyToken);
router.use('/withdraw', withdrawRoutes);
router.use('/assets', assetsRoutes);
router.use('/support', supportRoutes);

router.use('/webhook', webhooksRoutes);

export default router;

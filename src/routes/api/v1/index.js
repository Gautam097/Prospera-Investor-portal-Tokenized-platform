import express from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './users.routes.js';
import securityQuestionsRoutes from './securityQuestion.routes.js';

const router = express.Router();

// Use routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/security-question', securityQuestionsRoutes);

export default router;

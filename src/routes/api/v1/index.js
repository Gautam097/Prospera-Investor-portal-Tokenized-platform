import express from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './users.routes.js';

const router = express.Router();

// Use routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);

export default router;

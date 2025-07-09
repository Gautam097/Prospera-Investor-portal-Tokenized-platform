import express from 'express';
import v1Routes from './api/v1/index.js';

const router = express.Router();

// API version 1 routes
router.use('/v1', v1Routes);

// Health check
router.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

export default router;

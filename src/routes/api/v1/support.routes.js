import express from 'express';

const router = express.Router();

import * as SupportController from '../../../controllers/support/support.controller.js';
import userAuth, { isUserFreezed } from '../../../middleware/user.auth.js';

// POST ROUTES

// GET ROUTES
router.route('/tickets').get(userAuth, SupportController.getUserSupportTickets);

// DELETE ROUTES

export default router;
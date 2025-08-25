import express from 'express';

const router = express.Router();

import * as PublicPortalController from '../../../controllers/public-portal/public-portal.controller.js';

// POST ROUTES

// GET ROUTES
router.route('/zoho').get(PublicPortalController.getZohoAccessToken);

// POST ROUTES

// DELETE ROUTES

export default router;

import express from 'express';

const router = express.Router();

import * as PublicPortalController from '../../../controllers/public-portal/public-portal.controller.js';

// POST ROUTES

// GET ROUTES
router.route('/zoho/token').get(PublicPortalController.getZohoAccessToken);
router.route('/zoho/articles').get(PublicPortalController.getZohoArticles);
router.route('/zoho/articles/:id').get(PublicPortalController.getZohoArticleById);

// POST ROUTES

// DELETE ROUTES

export default router;

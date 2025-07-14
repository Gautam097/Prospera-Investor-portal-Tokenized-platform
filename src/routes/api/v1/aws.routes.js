import express from 'express';

const router = express.Router();

import * as AwsController from '../../../controllers/aws/aws.controller.js';

// POST ROUTES
router.route('/upload-onboarding-questionnaire-documents').post(AwsController.uploadOnboardingQuestionnaireDocuments);

// GET ROUTES

// POST ROUTES

// DELETE ROUTES
export default router;

import express from 'express';

const router = express.Router();

import * as SecurityQuestionController from '../../../controllers/securityQuestion/securityQuestion.controller.js';

// POST ROUTES
router.route('/').post(SecurityQuestionController.createSecurityQuestion);

// GET ROUTES
router.route('/').get(SecurityQuestionController.getAllSecurityQuestions);

// POST ROUTES
router.route('/:id').put(SecurityQuestionController.updateSecurityQuestion);

// DELETE ROUTES
router.route('/:id').delete(SecurityQuestionController.deleteSecurityQuestion);

export default router;

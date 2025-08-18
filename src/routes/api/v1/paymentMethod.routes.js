import express from 'express';

const router = express.Router();

import * as paymentMethodController from '../../../controllers/paymentMethod/paymentMethod.controller.js';
import userAuth from '../../../middleware/user.auth.js';

// POST ROUTES
router.route('/card/new').post(userAuth, paymentMethodController.addUserCard);

// GET ROUTES
router.route('/card').get(userAuth, paymentMethodController.getUserCards);
router.route('/card/:id').get(userAuth, paymentMethodController.getUserCardById);

// POST ROUTES

// DELETE ROUTES
router.route('/card/:id').delete(userAuth, paymentMethodController.deleteUserCard);

export default router;

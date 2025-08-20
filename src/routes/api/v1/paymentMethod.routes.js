import express from 'express';

const router = express.Router();

import * as paymentMethodController from '../../../controllers/paymentMethod/paymentMethod.controller.js';
import userAuth from '../../../middleware/user.auth.js';
import { sanitizeBankInput, validateBankAccountData } from '../../../middleware/bank.middleware.js';

// POST ROUTES
router.route('/card/new').post(userAuth, paymentMethodController.addUserCard);
router.route('/bank-account/new').post(userAuth, validateBankAccountData, sanitizeBankInput, paymentMethodController.addUserBankAccount);

// GET ROUTES
router.route('/card').get(userAuth, paymentMethodController.getUserCards);
router.route('/card/:id').get(userAuth, paymentMethodController.getUserCardById);
router.route('/bank-account').get(userAuth, paymentMethodController.getUserBankAccounts);
router.route('/bank-account/:id').get(userAuth, paymentMethodController.getUserBankAccountById);

// POST ROUTES

// DELETE ROUTES
router.route('/card/:id').delete(userAuth, paymentMethodController.deleteUserCard);
router.route('/bank-account/:id').delete(userAuth, paymentMethodController.deleteUserBankAccount);

export default router;

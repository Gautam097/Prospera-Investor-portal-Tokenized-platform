import express from 'express';

const router = express.Router();

import * as PaymentMethodController from '../../../controllers/paymentMethod/paymentMethod.controller.js';
import userAuth from '../../../middleware/user.auth.js';
import { bankAccountSeonMiddleware, cardSeonMiddleware, sanitizeBankInput, validateBankAccountData } from '../../../middleware/bank.middleware.js';

// POST ROUTES
router.route('/card/new').post(userAuth, cardSeonMiddleware, PaymentMethodController.addUserCard);
router.route('/bank-account/new').post(userAuth, validateBankAccountData, sanitizeBankInput, bankAccountSeonMiddleware, PaymentMethodController.addUserBankAccount);

// GET ROUTES
router.route('/card').get(userAuth, PaymentMethodController.getUserCards);
router.route('/card/:id').get(userAuth, PaymentMethodController.getUserCardById);
router.route('/bank-account').get(userAuth, PaymentMethodController.getUserBankAccounts);
router.route('/bank-account/:id').get(userAuth, PaymentMethodController.getUserBankAccountById);

// POST ROUTES

// DELETE ROUTES
router.route('/card/:id').delete(userAuth, PaymentMethodController.deleteUserCard);
router.route('/bank-account/:id').delete(userAuth, PaymentMethodController.deleteUserBankAccount);

export default router;

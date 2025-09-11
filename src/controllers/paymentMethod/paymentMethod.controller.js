import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { addBankAccount, getBankAccountById, getBankAccountsByUserId, saveCard } from '../../models/payment.model.js';
import { maskCardNumber, sanitizeCard } from '../../utils/card.encryption.js';

/**
 * @swagger
 * /payment/card/new:
 *   post:
 *     summary: Add a new user card
 *     description: Saves a new card for the authenticated user. Sensitive fields like CVV should not be stored.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - cardNumber
 *               - cvv
 *               - expiryMonth
 *               - expiryYear
 *               - cardHolderName
 *             properties:
 *               cardNumber:
 *                 type: string
 *                 example: "4111111111111111"
 *               cvv:
 *                 type: string
 *                 example: "234"
 *               cardHolderName:
 *                 type: string
 *                 example: "John Doe"
 *               expiryMonth:
 *                 type: integer
 *                 example: 12
 *               expiryYear:
 *                 type: integer
 *                 example: 2028
 *               cardType:
 *                 type: string
 *                 example: "VISA"
 *               nickname:
 *                 type: string
 *                 example: "Personal Card"
 *               isDefault:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Card added successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: "Card added successfully"
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "card_12345"
 *                     cardNumber:
 *                       type: string
 *                       example: "**** **** **** 1111"
 *                     expiryMonth:
 *                       type: string
 *                       example: "08"
 *                     expiryYear:
 *                       type: string
 *                       example: "2028"
 *                     brand:
 *                       type: string
 *                       example: "Visa"
 *       400:
 *         description: Missing or invalid card data
 *       401:
 *         description: Unauthorized, invalid or missing token
 *       500:
 *         description: Internal server error
 */
export async function addUserCard(req, res) {
    try {
        const { userId } = req.user;
        const cardData = req.body;

        const existingCards = await prisma.userCard.findMany({
            where: { userId, isActive: true },
        });

        console.log(existingCards.length);
        
        // If user already has 4 cards, return an error
        if (existingCards.length >= 4) {
            return sendError(
                res,
                'You can only have a maximum of 4 cards',
                'Card limit reached',
                400
            );
        }

        const result = await saveCard({
            userId,
            ...cardData,
        });

        return sendSuccess(res, result, 'Card added successfully');
    } catch (error) {
        logger.error('Error adding user card:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error adding user card', 500);
    }
}

/**
 * @openapi
 * /payment/card:
 *   get:
 *     summary: Get user's saved cards
 *     description: Fetch all active cards for the authenticated user.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Successfully fetched user cards
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Cards fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         example: "card_12345"
 *                       cardHolderName:
 *                         type: string
 *                         example: "John Doe"
 *                       maskedNumber:
 *                         type: string
 *                         example: "**** **** **** 4242"
 *                       expiryMonth:
 *                         type: integer
 *                         example: 8
 *                       expiryYear:
 *                         type: integer
 *                         example: 2027
 *                       cardType:
 *                         type: string
 *                         example: "VISA"
 *                       nickname:
 *                         type: string
 *                         example: "Personal Card"
 *                       isDefault:
 *                         type: boolean
 *                         example: true
 *                       isActive:
 *                         type: boolean
 *                         example: true
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                         example: "2025-08-18T10:15:30Z"
 *       401:
 *         description: Unauthorized - Invalid or missing token
 *       500:
 *         description: Internal Server Error
 */
export async function getUserCards(req, res) {
    try {
        const { userId } = req.user;

        const cards = await prisma.userCard.findMany({
            where: { userId, isActive: true },
            orderBy: { createdAt: 'desc' },
        });

        const sanitizedCards = await Promise.all(
            cards.map(async (card) => {
                const maskedNumber = await maskCardNumber(card.lastFourDigits);
                return sanitizeCard(card, maskedNumber);
            })
        );

        return sendSuccess(res, sanitizedCards, 'Cards fetched successfully');
    } catch (error) {
        logger.error('Error fetching user cards:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error fetching user cards', 500);
    }
}

/**
 * @openapi
 * /payment/card/{id}:
 *   get:
 *     summary: Get user card by ID
 *     description: Retrieve a specific saved card for the authenticated user by card ID.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the card to fetch
 *     responses:
 *       200:
 *         description: Card fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Card fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "card_12345"
 *                     cardHolderName:
 *                       type: string
 *                       example: "John Doe"
 *                     maskedNumber:
 *                       type: string
 *                       example: "**** **** **** 1234"
 *                     expiryMonth:
 *                       type: integer
 *                       example: 12
 *                     expiryYear:
 *                       type: integer
 *                       example: 2028
 *                     cardType:
 *                       type: string
 *                       example: "VISA"
 *                     nickname:
 *                       type: string
 *                       example: "Personal Card"
 *                     isDefault:
 *                       type: boolean
 *                       example: false
 *                     isActive:
 *                       type: boolean
 *                       example: true
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-18T10:15:30Z"
 *       404:
 *         description: Card not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Card not found
 *                 code:
 *                   type: string
 *                   example: NOT_FOUND
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 *                 code:
 *                   type: string
 *                   example: SERVER_ERROR
 */
export async function getUserCardById(req, res) {
    try {
        const { userId } = req.user;
        const { id } = req.params;

        const card = await prisma.userCard.findFirst({
            where: { id, userId, isActive: true },
        });

        if (!card) {
            return sendError(res, 'Card not found', 'NOT_FOUND', 404);
        }

        const maskedNumber = await maskCardNumber(card.lastFourDigits);
        return sendSuccess(
            res,
            await sanitizeCard(card, maskedNumber),
            'Card fetched successfully'
        );
    } catch (error) {
        logger.error('Error fetching user card:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error fetching user cards', 500);
    }
}

/**
 * @openapi
 * /payment/card/{id}:
 *   delete:
 *     summary: Delete a user card
 *     description: Soft delete a card by marking it as inactive and removing its default status.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the card to delete
 *         example: "card_12345"
 *     responses:
 *       200:
 *         description: Card deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Card deleted successfully
 *                 data:
 *                   type: "null"
 *                   example: null
 *       404:
 *         description: Card not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Card not found
 *                 code:
 *                   type: string
 *                   example: NOT_FOUND
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 *                 code:
 *                   type: string
 *                   example: SERVER_ERROR
 */
export async function deleteUserCard(req, res) {
    try {
        const { userId } = req.user;
        const { id } = req.params;

        const card = await prisma.userCard.findFirst({
            where: { id, userId, isActive: true },
        });

        if (!card) {
            return sendError(res, 'Card not found', 'NOT_FOUND', 404);
        }

        // Soft delete -> mark inactive
        await prisma.userCard.update({
            where: { id },
            data: { isActive: false, isDefault: false },
        });

        return sendSuccess(res, null, 'Card deleted successfully');
    } catch (error) {
        logger.error('Error deleting user card:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error deleting user card', 500);
    }
}

/**
 * @openapi
 * /payment/bank-account/new:
 *   post:
 *     summary: Add a new bank account for the user
 *     description: >
 *       Allows the authenticated user to add a new bank account.  
 *       Sensitive fields (like account number) will be securely stored.  
 *       Supports both **domestic accounts** and **nostro accounts** for international transfers.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - accountNumber
 *               - routingNumber
 *               - accountHolderName
 *             properties:
 *               accountNumber:
 *                 type: string
 *                 example: "123456789019"
 *                 description: Bank account number (will be encrypted)
 *               routingNumber:
 *                 type: string
 *                 example: "120000001"
 *                 description: Routing number (will be hashed)
 *               accountType:
 *                 type: string
 *                 enum: [CHECKING, SAVINGS, BUSINESS_CHECKING]
 *                 example: "SAVINGS"
 *               bankName:
 *                 type: string
 *                 example: "Chase Bank"
 *               accountHolderName:
 *                 type: string
 *                 example: "Anshul"
 *               branchName:
 *                 type: string
 *                 example: "Downtown Branch"
 *               swiftCode:
 *                 type: string
 *                 example: "CHASUS33"
 *               iban:
 *                 type: string
 *                 example: "US64SVBK1234567123"
 *               bankAddress:
 *                 type: string
 *                 example: "270 Park Avenue"
 *               bankCity:
 *                 type: string
 *                 example: "New York"
 *               bankState:
 *                 type: string
 *                 example: "NY"
 *               bankCountry:
 *                 type: string
 *                 example: "US"
 *               bankZipCode:
 *                 type: string
 *                 example: "10017"
 *               nickname:
 *                 type: string
 *                 example: "Main Checking"
 *               isDefault:
 *                 type: boolean
 *                 example: true
 *               isNostroAccount:
 *                 type: boolean
 *                 example: true
 *                 description: Whether this account is a Nostro account (for international transfers)
 *               nostroBankName:
 *                 type: string
 *                 example: "Nostro Chase Bank"
 *                 description: Nostro bank name (if `isNostroAccount` is true)
 *               nostroBankAccountNumber:
 *                 type: string
 *                 example: "123456789018"
 *                 description: Nostro bank account number (for international transfers)
 *               nostroAccountNumber:
 *                 type: string
 *                 example: "123456789018"
 *                 description: Nostro account number (for international transfers)
 *               nostroBankswiftCode:
 *                 type: string
 *                 example: "CHASUK33"
 *                 description: Nostro bank SWIFT code
 *               nostroBankswiftFee:
 *                 type: string
 *                 example: "23"
 *                 description: Fee charged by the Nostro bank for processing
 *               nostroBankCountry:
 *                 type: string
 *                 example: "UK"
 *               nostroBankAddress:
 *                 type: string
 *                 example: "London, UK"
 *     responses:
 *       200:
 *         description: Bank account added successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Bank account added successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "acc_12345"
 *                     userId:
 *                       type: string
 *                       example: "user_abc123"
 *                     bankName:
 *                       type: string
 *                       example: "Chase Bank"
 *                     accountType:
 *                       type: string
 *                       example: "SAVINGS"
 *                     nickname:
 *                       type: string
 *                       example: "Main Checking"
 *                     isDefault:
 *                       type: boolean
 *                       example: true
 *                     isNostroAccount:
 *                       type: boolean
 *                       example: true
 *                     nostroBankName:
 *                       type: string
 *                       example: "Nostro Chase Bank"
 *       400:
 *         description: Missing required fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Account number and routing number are required
 *                 code:
 *                   type: string
 *                   example: MISSING_FIELDS
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 *                 code:
 *                   type: string
 *                   example: SERVER_ERROR
 */
export async function addUserBankAccount(req, res) {
    try {
        const { userId } = req.user;
        const bankData = req.body;

        if (!bankData.accountNumber || !bankData.routingNumber) {
            return sendError(res, 'Account number and routing number are required', 'Missing fields!', 400);
        }

        const existingbankAccounts = await prisma.userBankAccount.findMany({
            where: { userId, isActive: true },
        });

        // If user already has 4 cards, return an error
        if (existingbankAccounts.length >= 4) {
            return sendError(
                res,
                'You can only have a maximum of 4 Bank account',
                'Bank account limit reached',
                400
            );
        }

        const result = await addBankAccount({
            userId,
            ...bankData
        });

        return sendSuccess(
            res,
            result,
            'Bank account added successfully'
        );
    } catch (error) {
        logger.error('Error adding user bank account:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error adding user bank account', 500);
    }
}

/**
 * @swagger
 * /payment/bank-account:
 *   get:
 *     summary: Get all bank accounts of the authenticated user
 *     description: Returns a list of all bank accounts linked to the authenticated user.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of bank accounts retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Bank accounts fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         example: "acc_12345"
 *                       accountHolderName:
 *                         type: string
 *                         example: "John Doe"
 *                       bankName:
 *                         type: string
 *                         example: "Chase Bank"
 *                       accountNumber:
 *                         type: string
 *                         description: Masked account number
 *                         example: "****5678"
 *                       routingNumber:
 *                         type: string
 *                         description: Masked routing number
 *                         example: "****1234"
 *                       iban:
 *                         type: string
 *                         nullable: true
 *                         example: "DE89370400440532013000"
 *                       isDefault:
 *                         type: boolean
 *                         example: true
 *                       isActive:
 *                         type: boolean
 *                         example: true
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *       500:
 *         description: Internal Server Error
 */
export async function getUserBankAccounts(req, res) {
    try {
        const { userId } = req.user;

        const accounts = await getBankAccountsByUserId(userId);

        if (!accounts || accounts.length === 0) {
            return sendSuccess(res, [], 'No bank accounts found');
        }

        return sendSuccess(
            res,
            accounts,
            'Bank accounts fetched successfully'
        );
    } catch (error) {
        logger.error('Error fetching user bank accounts:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error fetching user bank accounts', 500);
    }
}

/**
 * @swagger
 * /payment/bank-account/{id}:
 *   get:
 *     summary: Get a specific bank account by ID
 *     description: Fetch a bank account belonging to the authenticated user by its ID.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the bank account to retrieve
 *         schema:
 *           type: string
 *           example: "bank_acc_123"
 *     responses:
 *       200:
 *         description: Bank account retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Bank account fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "bank_acc_123"
 *                     accountHolderName:
 *                       type: string
 *                       example: "John Doe"
 *                     bankName:
 *                       type: string
 *                       example: "Chase Bank"
 *                     accountNumber:
 *                       type: string
 *                       description: Masked account number
 *                       example: "****5678"
 *                     routingNumber:
 *                       type: string
 *                       description: Masked routing number
 *                       example: "****1234"
 *                     iban:
 *                       type: string
 *                       example: "DE89370400440532013000"
 *                     swiftCode:
 *                       type: string
 *                       example: "CHASUS33"
 *                     isDefault:
 *                       type: boolean
 *                       example: true
 *                     isActive:
 *                       type: boolean
 *                       example: true
 *       404:
 *         description: Bank account not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Bank account not found
 *                 code:
 *                   type: string
 *                   example: NOT_FOUND
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 *                 code:
 *                   type: string
 *                   example: SERVER_ERROR
 */
export async function getUserBankAccountById(req, res) {
    try {
        const { userId } = req.user;
        const { id } = req.params;

        const account = await getBankAccountById(id, userId);

        if (!account) {
            return sendError(res, 'Bank account not found', 'Invalid account ID', 404);
        }

        return sendSuccess(
            res,
            account,
            'Bank account fetched successfully'
        );
    } catch (error) {
        logger.error('Error fetching user bank account by ID:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error fetching user bank account by ID', 500);
    }
}

/**
 * @swagger
 * /payment/bank-account/{id}:
 *   delete:
 *     summary: Delete a user bank account
 *     description: Soft deletes a bank account by marking it inactive and removing its default status.
 *     tags:
 *       - payment-methods
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the bank account to delete
 *         schema:
 *           type: string
 *           example: "bank_acc_123"
 *     responses:
 *       200:
 *         description: Bank account deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Bank account deleted successfully
 *                 data:
 *                   type: "null"
 *                   example: null
 *       404:
 *         description: Bank account not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Bank account not found
 *                 code:
 *                   type: string
 *                   example: NOT_FOUND
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 *                 code:
 *                   type: string
 *                   example: SERVER_ERROR
 */
export async function deleteUserBankAccount(req, res) {
    try {
        const { userId } = req.user;
        const { id } = req.params;

        const card = await prisma.userBankAccount.findFirst({
            where: { id, userId, isActive: true },
        });

        if (!card) {
            return sendError(res, 'Card not found', 'NOT_FOUND', 404);
        }

        // Soft delete -> mark inactive
        await prisma.userBankAccount.update({
            where: { id },
            data: { isActive: false, isDefault: false },
        });

        return sendSuccess(res, null, 'Bank Account deleted successfully');
    } catch (error) {
        logger.error('Error deleting user bank account:', error);
        return sendError(res, error.message || "Internal Server Error", 'Error deleting user bank account', 500);
    }
}
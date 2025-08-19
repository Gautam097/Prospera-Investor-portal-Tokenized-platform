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
 *               - expiryMonth
 *               - expiryYear
 *               - cardHolderName
 *             properties:
 *               cardNumber:
 *                 type: string
 *                 example: "4111111111111111"
 *               expiryMonth:
 *                 type: string
 *                 example: "08"
 *               expiryYear:
 *                 type: string
 *                 example: "2028"
 *               cardHolderName:
 *                 type: string
 *                 example: "John Doe"
 *               brand:
 *                 type: string
 *                 example: "Visa"
 *               billingAddress:
 *                 type: object
 *                 properties:
 *                   line1:
 *                     type: string
 *                     example: "123 Main St"
 *                   city:
 *                     type: string
 *                     example: "New York"
 *                   state:
 *                     type: string
 *                     example: "NY"
 *                   postalCode:
 *                     type: string
 *                     example: "10001"
 *                   country:
 *                     type: string
 *                     example: "US"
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

        const result = await saveCard({
            userId,
            ...cardData,
        });

        return sendSuccess(res, result, 'Card added successfully');
    } catch (error) {
        logger.error('Error adding user card:', error);
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *                       lastFourDigits:
 *                         type: string
 *                         example: "**** 4242"
 *                       expiryMonth:
 *                         type: string
 *                         example: "08"
 *                       expiryYear:
 *                         type: string
 *                         example: "2027"
 *                       brand:
 *                         type: string
 *                         example: "Visa"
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
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *                     lastFourDigits:
 *                       type: string
 *                       example: "**** **** **** 1234"
 *                     expiryMonth:
 *                       type: string
 *                       example: "12"
 *                     expiryYear:
 *                       type: string
 *                       example: "2028"
 *                     brand:
 *                       type: string
 *                       example: "Visa"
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
 *         description: Internal server error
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
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *         description: The ID of the card to delete.
 *         schema:
 *           type: string
 *           example: "card_12345"
 *     responses:
 *       200:
 *         description: Card deleted successfully.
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
 *         description: Card not found.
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
 *         description: Internal server error.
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
        return sendError(res, 'Internal Server Error', error.message, 500);
    }
}

/**
 * @openapi
 * /payment/bank-account/new:
 *   post:
 *     summary: Add a new bank account for the user
 *     description: Allows the authenticated user to add a new bank account. Sensitive fields (like account number) will be securely stored.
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
 *             properties:
 *               accountNumber:
 *                 type: string
 *                 example: "1234567890"
 *                 description: Bank account number (will be encrypted)
 *               routingNumber:
 *                 type: string
 *                 example: "110000000"
 *                 description: Routing number (will be hashed)
 *               accountType:
 *                 type: string
 *                 enum: [CHECKING, SAVINGS, BUSINESS_CHECKING]
 *                 example: "CHECKING"
 *               bankName:
 *                 type: string
 *                 example: "Chase Bank"
 *               accountHolderName:
 *                 type: string
 *                 example: "John Doe"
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
 *                       example: "CHECKING"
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
 *                 message:
 *                   type: string
 *                   example: Account number and routing number are required
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 */
export async function addUserBankAccount(req, res) {
    try {
        const { userId } = req.user;
        const bankData = req.body;

        if (!bankData.accountNumber || !bankData.routingNumber) {
            return sendError(res, 'Account number and routing number are required', 'Missing fields!', 400);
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
        logger.error('Error fetching user card:', error);
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *         description: Bank accounts fetched successfully or no accounts found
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
 *                         example: "****5678"
 *                       routingNumber:
 *                         type: string
 *                         example: "****1234"
 *                       iban:
 *                         type: string
 *                         example: "DE89370400440532013000"
 *                       isDefault:
 *                         type: boolean
 *                         example: true
 *                       isActive:
 *                         type: boolean
 *                         example: true
 *       401:
 *         description: Unauthorized - missing or invalid token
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
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *     responses:
 *       200:
 *         description: Bank account fetched successfully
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
 *                     accountNumber:
 *                       type: string
 *                       example: "****5678"
 *                     routingNumber:
 *                       type: string
 *                       example: "110000"
 *                     bankName:
 *                       type: string
 *                       example: "Chase Bank"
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
 *                 details:
 *                   type: string
 *                   example: Invalid account ID
 *       500:
 *         description: Internal server error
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
 *                 details:
 *                   type: string
 *                   example: Unexpected error occurred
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
        return sendError(res, 'Internal Server Error', error.message, 500);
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
 *         description: Bank account ID
 *         schema:
 *           type: string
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
 *                   example: Bank Account deleted successfully
 *                 data:
 *                   type: "null"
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
 *                 message:
 *                   type: string
 *                   example: Card not found
 *                 error:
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
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 *                 error:
 *                   type: string
 *                   example: Detailed error message
 */
export async function deleteUserHBankAccount(req, res) {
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
        return sendError(res, 'Internal Server Error', error.message, 500);
    }
}
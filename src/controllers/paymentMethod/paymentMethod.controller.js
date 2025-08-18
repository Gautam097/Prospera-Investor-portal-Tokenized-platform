import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { addBankAccount, getBankAccountById, getBankAccountsByUserId, saveCard } from '../../models/payment.model.js';
import { maskCardNumber, sanitizeCard } from '../../utils/card.encryption.js';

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
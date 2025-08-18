import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { saveCard } from '../../models/payment.model.js';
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
        return sendError(res, 'Internal Server Error', 'Server Error', 500);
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
        return sendError(res, 'Internal Server Error', 'Server Error', 500);
    }
}

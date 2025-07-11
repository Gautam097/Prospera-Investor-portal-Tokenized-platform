import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

export async function createSecurityQuestion(req, res) {
    const { question, maxAnswerLength } = req.body;

    if (!question || !maxAnswerLength) {
        return sendError(res, 'Question and answer are required', 'Validation Error', 400);
    }

    try {
        const newQuestion = await prisma.securityQuestion.create({
            data: {
                question,
                maxAnswerLength,
            },
        });

        return sendSuccess(res, 'Security question created successfully', newQuestion, 201);
    } catch (error) {
        logger.error('Create SecurityQuestion Error:', error);
        return sendError(res, 'Failed to create security question', 'Server Error', 500);
    }
}

export async function updateSecurityQuestion(req, res) {
    const { id } = req.params;
    const { question, maxAnswerLength } = req.body;

    if (!question && !maxAnswerLength) {
        return sendError(res, 'Nothing to update', 'Validation Error', 400);
    }

    try {
        // Check if the question exists
        const existing = await prisma.securityQuestion.findUnique({ where: { id } });
        if (!existing) {
            return sendError(res, 'Security question not found', 'Not Found', 404);
        }

        const updatedQuestion = await prisma.securityQuestion.update({
            where: { id },
            data: {
                ...(question && { question }),
                ...(maxAnswerLength && { maxAnswerLength }),
            },
        });

        return sendSuccess(res, updatedQuestion, 'Security question updated successfully', 200);
    } catch (error) {
        logger.error('Update SecurityQuestion Error:', error);
        return sendError(res, 'Failed to update security question', 'Server Error', 500);
    }
}

export async function deleteSecurityQuestion(req, res) {
    const { id } = req.params;

    try {
        // Check if the question exists
        const existing = await prisma.securityQuestion.findUnique({ where: { id } });
        if (!existing) {
            return sendError(res, 'Security question not found', 'Not Found', 404);
        }

        await prisma.securityQuestion.delete({
            where: { id },
        });

        return sendSuccess(res, null, 'Security question deleted successfully', 200);
    } catch (error) {
        logger.error('Delete SecurityQuestion Error:', error);
        return sendError(res, 'Failed to delete security question', 'Server Error', 500);
    }
}

export async function getAllSecurityQuestions(req, res) {
    try {
        const questions = await prisma.securityQuestion.findMany({
            orderBy: {
                createdAt: 'desc',
            },
        });

        if (!questions || questions.length === 0) {
            return sendError(res, 'No security questions found', 'Not Found', 404);
        }

        return sendSuccess(res, questions, 'Security questions retrieved successfully', 200);
    } catch (error) {
        logger.error('getAllSecurityQuestions Error:', error);
        return sendError(
            res,
            error.message || 'Failed to retrieve security questions',
            'Server Error',
            500
        );
    }
}

import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

/**
 * @swagger
 * /security-questions:
 *   post:
 *     tags:
 *       - security-question
 *     summary: Create a new security question
 *     description: Adds a new question for security verification.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - question
 *               - maxAnswerLength
 *             properties:
 *               question:
 *                 type: string
 *                 example: What was the name of your first pet?
 *               maxAnswerLength:
 *                 type: integer
 *                 example: 100
 *     responses:
 *       '201':
 *         description: Security question created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SecurityQuestionResponse'
 *       '400':
 *         description: Validation error
 *       '500':
 *         description: Server error
 */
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

/**
 * @swagger
 * /security-questions/{id}:
 *   put:
 *     tags:
 *       - security-question
 *     summary: Update a security question
 *     description: Update an existing security question by ID.
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the security question to update
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               question:
 *                 type: string
 *                 example: What is your favorite book?
 *               maxAnswerLength:
 *                 type: integer
 *                 example: 80
 *     responses:
 *       '200':
 *         description: Security question updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SecurityQuestionResponse'
 *       '400':
 *         description: Validation error
 *       '404':
 *         description: Security question not found
 *       '500':
 *         description: Server error
 */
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

/**
 * @swagger
 * /security-questions/{id}:
 *   delete:
 *     tags:
 *       - security-question
 *     summary: Delete a security question
 *     description: Delete a security question by ID.
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the security question to delete
 *     responses:
 *       '200':
 *         description: Security question deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: Security question deleted successfully
 *       '404':
 *         description: Security question not found
 *       '500':
 *         description: Server error
 */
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

/**
 * @swagger
 * /security-questions:
 *   get:
 *     tags:
 *       - security-question
 *     summary: Get all security questions
 *     description: Retrieve a list of all security questions.
 *     responses:
 *       '200':
 *         description: List of security questions
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/SecurityQuestion'
 *                 message:
 *                   type: string
 *                   example: Security questions retrieved successfully
 *       '404':
 *         description: No security questions found
 *       '500':
 *         description: Server error
 */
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

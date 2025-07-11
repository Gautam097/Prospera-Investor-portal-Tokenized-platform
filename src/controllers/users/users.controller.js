import { PrismaClient } from '@prisma/client';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

const prisma = new PrismaClient();

export const getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                profile: true,
                securityQuestions: true,
            },
        });

        return sendSuccess(res, users, 'Users fetched successfully');
    } catch (error) {
        console.error('Error fetching users:', error);
        return sendError(res, error, 'Failed to fetch users');
    }
};

import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { sendError } from '../utils/sendResponse';

const prisma = new PrismaClient();

export default async function userAuth(req, res, next) {
    try {
        // access authorize header to validate request
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return sendError(res, error, 'No token provided', 401);
        }

        const token = authHeader.split(' ')[1];
        const decodedToken = jwt.verify(token, process.env.JWT_SECRET);

        const { userId } = decodedToken;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            logger.error('User not found:', error);
            return sendError(res, error, 'User not found', 401);
        }

        req.user = decodedToken; // You can attach full user info or just decodedToken if needed
        next();
    } catch (error) {
        logger.error('Error fetching users:', error);
        return sendError(res, error, 'Authentication Failed!', 401);
    }
}

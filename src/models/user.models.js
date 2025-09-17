import prisma from '../lib/prisma.js';

export async function getUserMfaSecret(email) {
    try {
        if (!email || typeof email !== 'string') {
            throw new Error('Invalid email provided');
        }

        const user = await prisma.user.findUnique({
            where: { email },
            select: { mfaSecret: true },
        });

        return user?.mfaSecret || null;
    } catch (error) {
        console.error('Error fetching MFA secret:', error);
        throw new Error('Failed to fetch MFA secret');
    }
}

export async function getUserLatestSession(userId) {
    const sessions = await prisma.userSession.findMany({
        where: {
            userId,
            isCurrent: true,
        },
        orderBy: { lastActive: 'desc' },
    });

    const latestSesion = sessions.length > 0 ? sessions[0] : null;

    return latestSesion
}
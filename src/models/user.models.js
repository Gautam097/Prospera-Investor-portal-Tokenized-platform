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

export async function validateUsername(username) {
    try {
        if (!username) return false; // guard
        username = username.toLowerCase();

        const existingUser = await prisma.user.findUnique({
            where: { username },
            select: { id: true },
        });

        const existingPending = await prisma.pendingUserRegistration.findUnique({
            where: { username },
            select: { email: true },
        });

        return !!(existingUser || existingPending);
    } catch (error) {
        console.error("Error validating username:", error);
        throw error; // keep original error
    }
}


export async function getDefaultRoleForUser() {
    try {
        const defaultRole = await prisma.role.findFirst({
            where: {
                isDefault: true,
                status: "ACTIVE",
            },
        });

        if (!defaultRole) {
            return null;
        }

        return defaultRole;
    } catch (error) {
        return null;
    }
}
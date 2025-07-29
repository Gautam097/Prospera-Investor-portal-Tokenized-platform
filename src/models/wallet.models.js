import prisma from '../lib/prisma.js';

export async function getDefaultPerferedCurrency() {
    try {
        const defaultCurrency = await prisma.supportedCurrency.findFirst({
            where: { code: 'USD', isActive: true },
        });

        if (!defaultCurrency) {
            throw new Error('Default currency USD not found.');
        }

        return defaultCurrency;
    } catch (error) {
        console.error('Error fetching preferred currency:', error);
        throw new Error('Failed to fetch preferred currency');
    }
}

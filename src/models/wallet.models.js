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

export async function getTokenNetworkId(tokenId, networkId) {
    const tokenNetwork = await prisma.tokenNetwork.findFirst({
        where: {
            tokenId,
            networkId,
        },
        select: { id: true },
    });

    if (!tokenNetwork) {
        throw new Error("Invalid tokenId or networkId combination.");
    }

    return tokenNetwork.id;
}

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

export async function getPusdTokenNetworkId() {
    try {
        // fetch token
        const token = await prisma.supportedToken.findUnique({
            where: { code: "PUSD" },
            select: { id: true },
        });

        if (!token) {
            throw new Error("PUSD token not found");
        }

        // fetch network
        const network = await prisma.supportedNetwork.findUnique({
            where: { code: "PUSD" },
            select: { id: true },
        });

        if (!network) {
            throw new Error("PUSD network not found");
        }

        // fetch tokenNetwork
        const tokenNetwork = await prisma.tokenNetwork.findUnique({
            where: {
                tokenId_networkId: {
                    tokenId: token.id,
                    networkId: network.id,
                },
            },
            select: { id: true },
        });

        if (!tokenNetwork) {
            throw new Error("TokenNetwork for PUSD not found");
        }

        return tokenNetwork.id;
    } catch (error) {
        logger.error("Error fetching PUSD TokenNetworkId:", error);
        throw error;
    }
}

import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

export async function getAllAssetsAndNetworks(req, res) {
    try {
        const tokens = await prisma.supportedToken.findMany({
            include: {
                tokenNetworks: {
                    include: {
                        network: true,
                    },
                },
            },
        });

        // sort tokens by name (case-insensitive)
        const sortedTokens = tokens.sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
        );

        const result = sortedTokens.map(token => ({
            id: token.id,
            code: token.code,
            name: token.name,
            symbol: token.symbol,
            logoUrl: token.logoUrl,
            isActive: token.isActive,
            networks: token.tokenNetworks.map(tn => ({
                id: tn.network.id,
                code: tn.network.code,
                name: tn.network.name,
                fireblocksAssetSuffix: tn.network.fireblocksAssetSuffix,
                logoUrl: tn.network.logoUrl,
                fireblocksAssetId: tn.fireblocksAssetId,
                isActive: tn.network.isActive,
                tokenNetworkIsActive: tn.isActive, // include relation isActive too
            })),
        }));

        return sendSuccess(res, result, "All assets (active & inactive) fetched successfully");
    } catch (error) {
        logger.error("getAllAssetsAndNetworks error:", error);
        return sendError(
            res,
            error.message || "Internal Server Error",
            "Failed to fetch assets",
            500
        );
    }
}

export async function updateTokenActiveState(req, res) {
    try {
        const { tokens } = req.body;
        // tokens = [{ id: "uuid1", isActive: true }, { id: "uuid2", isActive: false }]

        if (!Array.isArray(tokens) || tokens.length === 0) {
            return sendError(res, "Validation Error", "tokens array is required", 400);
        }

        // Run updates in a transaction
        const updatedTokens = await prisma.$transaction(
            tokens.map(token =>
                prisma.supportedToken.update({
                    where: { id: token.id },
                    data: { isActive: token.isActive },
                })
            )
        );

        return sendSuccess(res, { tokens: updatedTokens }, "Token active states updated successfully");
    } catch (error) {
        logger.error("updateTokenActiveState error:", error);
        return sendError(
            res,
            error.message || "Internal Server Error",
            "Failed to update token active states",
            500
        );
    }
}

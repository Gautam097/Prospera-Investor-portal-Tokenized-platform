import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { convertToken, getProsperaToken } from '../../models/wallet.models.js';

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

export async function addFiatCurrency(req, res) {
    try {
        const { code, name, symbol, logoUrl, referenceCode, price } = req.body;

        if (!code || !name || !symbol || !referenceCode || !price) {
            return sendError(res, "Validation Error", "Missing required fields", 400);
        }

        // 1. Ensure currency exists (or create it)
        let currency = await prisma.supportedCurrency.findUnique({ where: { code } });

        if (!currency) {
            currency = await prisma.supportedCurrency.create({
                data: { code, name, symbol, logoUrl },
            });
        }

        // 2. Ensure reference currency exists
        const referenceCurrency = await prisma.supportedCurrency.findUnique({
            where: { code: referenceCode },
        });

        if (!referenceCurrency) {
            return sendError(res, "Reference currency not found", `Reference currency '${referenceCode}' does not exist`, 404);
        }

        // 3. Create or update currency price
        const currencyPrice = await prisma.currencyPrice.upsert({
            where: {
                currencyId_referenceCurrencyId: {
                    currencyId: currency.id,
                    referenceCurrencyId: referenceCurrency.id,
                },
            },
            update: { price },
            create: {
                currencyId: currency.id,
                referenceCurrencyId: referenceCurrency.id,
                price,
            },
        });

        return sendSuccess(res, {
            currency,
            price: currencyPrice
        }, "Fiat currency added successfully");
    } catch (error) {
        logger.error("addFiatCurrency error:", error);
        return sendError(
            res,
            error.message || "Internal Server Error",
            "Failed to add fiat currency",
            500
        );
    }
}

export async function getAllSupportedCurrencies(req, res) {
    try {
        const currencies = await prisma.supportedCurrency.findMany({
            where: { isActive: true },
            include: {
                pricedAsCurrency: {
                    orderBy: { timestamp: "desc" },
                    take: 1, // get only the latest price
                    include: {
                        referenceCurrency: true,
                    },
                },
            },
        });

        // Format response
        const result = currencies.map((currency) => ({
            id: currency.id,
            code: currency.code,
            name: currency.name,
            symbol: currency.symbol,
            logoUrl: currency.logoUrl,
            isActive: currency.isActive,
            latestPrice:
                currency.pricedAsCurrency.length > 0
                    ? {
                        price: currency.pricedAsCurrency[0].price,
                        referenceCode: currency.pricedAsCurrency[0].referenceCurrency.code,
                        timestamp: currency.pricedAsCurrency[0].timestamp,
                    }
                    : null,
        }));

        return sendSuccess(res, result, "Currencies fetched successfully");
    } catch (error) {
        console.error("Error in getAllCurrencies:", error);
        return sendError(res, "Internal Server Error", error.message, 500);
    }
}

/**
 * @swagger
 * /assets/pusd/conversion:
 *   get:
 *     summary: Convert PROSPERA token to another token
 *     description: Converts a given amount of the PROSPERA token into the requested target token based on current exchange rates.
 *     tags:
 *       - assets
 *     parameters:
 *       - in: query
 *         name: tokenId
 *         schema:
 *           type: string
 *         required: true
 *         description: ID of the target token to convert to
 *         example: "sdfghjk"
 *       - in: query
 *         name: amount
 *         schema:
 *           type: number
 *           format: float
 *         required: true
 *         description: Amount of PROSPERA tokens to convert
 *         example: 100
 *     responses:
 *       201:
 *         description: Conversion request successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Conversion request initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     convertedAmount:
 *                       type: string
 *                       description: Converted amount of the target token
 *                       example: "100.0297"
 *                     fromUsdValue:
 *                       type: string
 *                       description: USD value of the source tokens
 *                       example: "100"
 *       400:
 *         description: Invalid request parameters
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function getConvertTokenConversion(req, res) {
    try {
        const { tokenId, amount } = req.query;
        if (!tokenId || !amount || isNaN(amount) || parseFloat(amount) <= 0) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        const prosperaToken = await getProsperaToken();

        const tokenPrice = await convertToken({
            fromTokenId: prosperaToken.token.id,
            amount,
            toTokenId: tokenId
        })

        return sendSuccess(res, tokenPrice, "Conversion request initiated", 201);
    } catch (error) {
        logger.error("Error in getTokenConversion:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, generatePresignedUrl, getObjectCdnUrl } from "../../services/aws/s3.js";

const publicDirectoryPath = path.join(process.cwd(), "public", "csv");

/**
 * @swagger
 * /buyToken/download:
 *   get:
 *     summary: Export user's token purchase history as CSV
 *     description: >
 *       This endpoint exports the logged-in user's token purchase history in CSV format, uploads it to S3, and returns a signed URL for download.  
 *       The CSV includes purchase ID, token details, fiat/crypto transactions, amount, and status.
 *     tags:
 *       - buyToken
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Token purchase data exported successfully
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
 *                   example: Token purchase data CSV uploaded successfully
 *                 data:
 *                   type: string
 *                   example: https://your-s3-bucket-url/token_purchases_123.csv
 *       401:
 *         description: Unauthorized - User not logged in
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Unauthorized
 *       404:
 *         description: No token purchases found for this user
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: No token purchases found for this user
 *       500:
 *         description: Internal server error while exporting data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Export Token purchase data Error
 */

export async function exportBuyTokenTransaction(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) {
            return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
        }

        // Fetch token purchases for the user
        const purchases = await prisma.tokenPurchase.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
            include: {
                tokenNetwork: true,
                fiatTransaction: true,
                cryptoTransaction: true,
            },
        });

        if (!purchases.length) {
            return sendError(res, new Error("No token purchases found for this user"), "Not Found", 404);
        }

        // Convert the data to CSV format
        const csvData = purchases.map((purchase) => ({
            PurchaseId: purchase.id,
            UserId: purchase.userId,
            TokenNetwork: purchase.tokenNetwork?.name || "", // assuming TokenNetwork has `name`
            AmountToken: purchase.amountToken.toString(),
            TokenPrice: purchase.tokenPrice.toString(),
            TotalCost: purchase.totalCost.toString(),
            FiatTransactionId: purchase.fiatTransactionId || "",
            FiatPaymentMethod: purchase.fiatTransaction?.paymentMethod || "",
            CryptoTransactionId: purchase.cryptoTransactionId || "",
            CryptoTxHash: purchase.cryptoTransaction?.txHash || "",
            Status: purchase.status,
            CreatedAt: purchase.createdAt,
        }));

        const csv = new ObjectsToCsv(csvData);

        // Ensure folder exists
        if (!fs.existsSync(publicDirectoryPath)) {
            fs.mkdirSync(publicDirectoryPath, { recursive: true });
        }

        const fileName = `token_purchases_${userId}.csv`;
        const filePath = path.join(publicDirectoryPath, fileName);

        // Remove if exists
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        await csv.toDisk(filePath);

        // Upload CSV to S3
        const s3Key = await uploadFile(filePath, fileName, "token_purchase_data");

        // Get permanent CDN URL (if using CloudFront/CDN)
        // const cdnUrl = await getObjectCdnUrl(s3Key);

        // OR if you want temporary signed URL (expires in 1hr by default):
        const cdnUrl = await generatePresignedUrl(s3Key);

        // Delete local file after upload
        fs.unlinkSync(filePath);

        return sendSuccess(res, cdnUrl, "Token purchase data CSV uploaded successfully", 200);
    } catch (error) {
        console.error("Error exporting token purchase data:", error);
        logger.error("Export Token purchase data error:", error);
        return sendError(res, error, "Export Token purchase data Error");
    }
}

export async function getUserAvailableTokens(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        // Fetch user with vault, wallet, tokenHoldings + fiat holdings
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                preferredCurrency: true,
                tokenHoldings: true,
                vault: {
                    include: {
                        wallets: {
                            include: {
                                tokenNetwork: {
                                    include: {
                                        token: true,
                                        network: true,
                                    },
                                },
                                fiatHoldings: {
                                    include: {
                                        currency: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        if (!user) return sendError(res, null, "User not found", 404);

        const preferredCurrencyCode = user.preferredCurrency?.code || "USD";

        // ================================
        // Group Wallets by Token (Crypto)
        // ================================
        const wallets = (user.vault?.wallets || []).reduce((acc, wallet) => {
            const tokenCode = wallet.tokenNetwork.token.code;

            if (!acc[tokenCode]) {
                acc[tokenCode] = {
                    token: wallet.tokenNetwork.token,
                    totalAmount: new Decimal(0),
                    networks: [],
                };
            }

            acc[tokenCode].totalAmount = acc[tokenCode].totalAmount.plus(new Decimal(wallet.amount));
            acc[tokenCode].networks.push({
                id: wallet.tokenNetwork.network.id,
                name: wallet.tokenNetwork.network.name,
                code: wallet.tokenNetwork.network.code,
                address: wallet.address,
                amount: wallet.amount,
            });

            return acc;
        }, {});

        const mergedWallets = Object.values(wallets).map((entry) => ({
            token: entry.token,
            amount: entry.totalAmount.toString(),
            networks: entry.networks,
        }));

        // ================================
        // Fiat Holdings
        // ================================
        const fiatHoldings = await prisma.fiatHolding.findMany({
            where: {
                walletId: { in: user.vault?.wallets.map((w) => w.id) || [] },
            },
            include: {
                currency: true,
            },
        });

        const formattedFiatHoldings = fiatHoldings.map((fh) => ({
            currency: fh.currency.code,
            amount: fh.amount.toFixed(2),
        }));

        // ================================
        // Token Holdings (Staked + Liquid)
        // ================================
        const liquidTokens = Number(user.tokenHoldings?.liquidTokens || 0);
        const stakedTokens = Number(user.tokenHoldings?.stakedTokens || 0);
        const totalTokens = liquidTokens + stakedTokens;

        // ================================
        // Get PROSPERA Token Price
        // ================================
        const prosperaPriceEntry = await prisma.tokenPrice.findFirst({
            where: {
                token: { code: "PROSPERA" },
                quoteCurrency: { code: preferredCurrencyCode },
            },
            include: {
                token: true,
                quoteCurrency: true,
            },
        });

        const prosperaPrice = Number(prosperaPriceEntry?.price || 0);
        const tokenHoldingsValue = totalTokens * prosperaPrice;

        // ================================
        // Final Response
        // ================================
        return sendSuccess(res, {
            preferredCurrency: preferredCurrencyCode,
            wallets: mergedWallets,       // Crypto
            fiatHoldings: formattedFiatHoldings, // Fiat
            tokenHoldings: {
                liquid: liquidTokens,
                staked: stakedTokens,
                total: tokenHoldingsValue.toFixed(2),
                token: "PROSPERA",
                pricePerToken: prosperaPrice.toFixed(2),
            },
        });

    } catch (error) {
        logger.error("getUserWalletDetails error:", error);
        return sendError(res, error, "Error fetching wallet details");
    }
}

import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import qrcode from 'qrcode';
import { Parser } from "json2csv";
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { createUserWallet, fireblocks, getSupportedAssets, moveAssetsToAdminVault } from '../../services/fireblock/index.js';
import { createFiatTransaction, createTransaction } from '../../models/transaction.model.js';
import { Prisma } from '@prisma/client';
import { getCryptoExchangeRate, getExchangeRate, getProsperaTokenprice, getTokenNetwork } from '../../models/wallet.models.js';
import { withdrawalRequestHandler } from '../../services/withdraw/index.js';
import { tokenPurchaseHandler } from '../../services/buyToken/index.js';
import { getBankAccountById, getDecryptedCard } from '../../models/payment.model.js';
import { validateBankAccountTrnxData } from '../../utils/bank.utils.js';
import { validateCardTrnxData } from '../../utils/card.encryption.js';

// remove for production
export const seedWalletForUser = async (req, res) => {
    try {
        const { userId } = req.query;

        // Seed TokenHoldings if not already present
        const tokenHoldings = await prisma.tokenHoldings.findUnique({
            where: { userId },
        });

        if (!tokenHoldings) {
            await prisma.tokenHoldings.create({
                data: {
                    userId,
                    liquidTokens: new Decimal('1000'),
                    stakedTokens: new Decimal('0'),
                },
            });
            console.log(`Seeded TokenHoldings for user ${userId}`);
        } else {
            await prisma.tokenHoldings.update({
                where: { userId },
                data: {
                    liquidTokens: new Decimal('1000'),
                    stakedTokens: new Decimal('0'),
                },
            });
            console.log(`Updated TokenHoldings for user ${userId}`);
        }


        return res.status(200).json({ message: 'Wallet seeded' });
    } catch (error) {
        console.error('Error seeding wallet for user:', error);
        return res.status(500).json({ error: 'Failed to seed wallet for user' });
    }
}


/**
 * @swagger
 * /wallet:
 *   get:
 *     summary: Get user wallet details
 *     description: Fetches the authenticated user's wallet details, fiat vault holdings, crypto wallets, and token holdings.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User wallet details fetched successfully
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
 *                   example: Success
 *                 data:
 *                   type: object
 *                   properties:
 *                     preferredCurrency:
 *                       type: string
 *                       example: "USD"
 *                     fiatVault:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfalbx07000jbmdfn052zy7y"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         totalInPreferredCurrency:
 *                           type: string
 *                           example: "1000"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-08T03:57:14.839Z"
 *                         updatedAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-08T03:57:14.839Z"
 *                         holdings:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                                 example: "cmfaljjkr0004bmgjm2q7aetg"
 *                               vaultId:
 *                                 type: string
 *                                 example: "cmfalbx07000jbmdfn052zy7y"
 *                               currencyId:
 *                                 type: string
 *                                 example: "cmel62n1w000005jpibbohe56"
 *                               amount:
 *                                 type: string
 *                                 example: "1900"
 *                               updatedAt:
 *                                 type: string
 *                                 format: date-time
 *                                 example: "2025-09-08T04:04:15.812Z"
 *                               banktransferHoldings:
 *                                 type: string
 *                                 example: "950"
 *                               cardHoldings:
 *                                 type: string
 *                                 example: "950"
 *                               applePayHoldings:
 *                                 type: string
 *                                 example: "0"
 *                               valueInPreferredCurrency:
 *                                 type: string
 *                                 example: "0"
 *                               currency:
 *                                 type: object
 *                                 properties:
 *                                   id:
 *                                     type: string
 *                                   code:
 *                                     type: string
 *                                     example: "USD"
 *                                   name:
 *                                     type: string
 *                                     example: "US Dollar"
 *                                   symbol:
 *                                     type: string
 *                                     example: "$"
 *                                   logoUrl:
 *                                     type: string
 *                                     nullable: true
 *                                     example: null
 *                                   isActive:
 *                                     type: boolean
 *                                     example: true
 *                     wallets:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           token:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                                 example: "token_123"
 *                               code:
 *                                 type: string
 *                                 example: "USDT"
 *                               name:
 *                                 type: string
 *                                 example: "Base Sepolia"
 *                               symbol:
 *                                 type: string
 *                                 example: "ETH_TEST5"
 *                               logoUrl:
 *                                 type: string
 *                                 nullable: true
 *                               isActive:
 *                                 type: boolean
 *                           amount:
 *                             type: string
 *                             example: "180"
 *                           price:
 *                             type: string
 *                             example: "1.00"
 *                           valueInPreferredCurrency:
 *                             type: string
 *                             example: "180.00"
 *                           networks:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 id:
 *                                   type: string
 *                                   example: "net_001"
 *                                 name:
 *                                   type: string
 *                                   example: "Ethereum Mainnet"
 *                                 code:
 *                                   type: string
 *                                   example: "ETH"
 *                                 address:
 *                                   type: string
 *                                   example: "0x1234567890abcdef1234567890abcdef12345678"
 *                                 amount:
 *                                   type: string
 *                                   example: "1200.75"
 *                     tokenHoldings:
 *                       type: object
 *                       properties:
 *                         liquid:
 *                           type: number
 *                           example: 500
 *                         staked:
 *                           type: number
 *                           example: 1500
 *                         total:
 *                           type: string
 *                           example: "2000.00"
 *                         token:
 *                           type: string
 *                           example: "PUSD"
 *                         pricePerToken:
 *                           type: string
 *                           example: "1.00"
 *                     totalWalletBalance:
 *                       type: string
 *                       example: "4331.74"

 *       401:
 *         description: Unauthorized - missing or invalid token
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
 *                 error:
 *                   type: string
 *                   example: Unauthorized
 *       404:
 *         description: User not found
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
 *                   example: User not found
 *       500:
 *         description: Internal Server Error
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
 *                   example: Error fetching wallet details
 *                 error:
 *                   type: string
 *                   example: Detailed error message
 */
export async function getUserWalletDetails(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        // Fetch user with vaults and holdings
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                preferredCurrency: true,
                tokenHoldings: true,
                fiatVault: {
                    include: {
                        holdings: {
                            include: {
                                currency: true,
                            },
                        },
                    },
                },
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
                            },
                        },
                    },
                },
            },
        });

        if (!user) return sendError(res, null, "User not found", 404);

        const preferredCurrencyCode = user.preferredCurrency?.code || "USD";

        // ================================
        // Group Crypto Wallets by Token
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

        // ================================
        // Get Crypto Prices + Calculate Value
        // ================================
        const mergedWallets = await Promise.all(
            Object.values(wallets).map(async (entry) => {
                const amount = entry.totalAmount.toNumber();
                let price = 0;
                let valueInPreferredCurrency = 0;

                try {
                    // Fetch price for this token in preferred currency
                    price = await getCryptoExchangeRate(entry.token.id, user?.preferredCurrency?.id);
                    valueInPreferredCurrency = amount * price;
                } catch (err) {
                    console.error(`Error fetching price for ${entry.token.code}:`, err.message);
                }

                return {
                    token: entry.token,
                    amount: amount.toString(),
                    price: price.toFixed(4),
                    valueInPreferredCurrency: valueInPreferredCurrency.toFixed(4),
                    networks: entry.networks.sort((a, b) => a.name.localeCompare(b.name)),
                };
            })
        );

        // Sort by value first, then token name
        const sortedWallets = mergedWallets.sort((a, b) => {
            if (Number(b.amount) !== Number(a.amount)) {
                return Number(b.amount) - Number(a.amount);
            }
            return a.token.name.localeCompare(b.token.name);
        });

        // ================================
        // Fiat Vault Holdings with Conversion
        // ================================
        let totalFiatValue = 0;
        const fiatHoldingsWithValue = [];

        for (const holding of user.fiatVault?.holdings || []) {
            const amount = Number(holding.amount) || 0;
            const currencyCode = holding.currency.code;
            let valueInPreferredCurrency = amount;

            if (currencyCode !== preferredCurrencyCode) {
                try {
                    const rate = await getExchangeRate(holding.currency.id, user?.preferredCurrency?.id);
                    if (rate && !isNaN(rate)) {
                        valueInPreferredCurrency = amount * rate;
                    }
                } catch (err) {
                    console.error(
                        `Error converting ${currencyCode} to ${preferredCurrencyCode}:`,
                        err.message
                    );
                }
            }

            totalFiatValue += valueInPreferredCurrency;

            fiatHoldingsWithValue.push({
                ...holding,
                valueInPreferredCurrency: valueInPreferredCurrency.toFixed(4),
            });
        }

        const sortedFiatHoldings = fiatHoldingsWithValue.sort((a, b) => {
            if (Number(b.amount) !== Number(a.amount)) {
                return Number(b.amount) - Number(a.amount);
            }
            return a.currency.name.localeCompare(b.currency.name);
        });

        const sortedFiatVault = {
            ...user.fiatVault,
            totalInPreferredCurrency: totalFiatValue.toFixed(4),
            holdings: sortedFiatHoldings,
        };

        // ================================
        // Token Holdings (Staked + Liquid)
        // ================================
        const liquidTokens = Number(user.tokenHoldings?.liquidTokens || 0);
        const stakedTokens = Number(user.tokenHoldings?.stakedTokens || 0);
        const totalTokens = liquidTokens + stakedTokens;

        // ================================
        // Get PROSPERA Token Price
        // ================================
        const prosperaPriceEntry = await getProsperaTokenprice();

        const prosperaPrice = Number(prosperaPriceEntry?.price || 0);
        const tokenHoldingsValue = totalTokens * prosperaPrice;

        const tokenHoldings = {
            liquid: liquidTokens,
            staked: stakedTokens,
            total: tokenHoldingsValue.toFixed(4),
            token: prosperaPriceEntry.token.code,
            pricePerToken: prosperaPrice.toFixed(4),
        };

        // ================================
        // Calculate Total Wallet Balance
        // ================================
        const cryptoTotalValue = sortedWallets.reduce(
            (sum, w) => sum + Number(w.valueInPreferredCurrency),
            0
        );

        const totalWalletBalance = Number(totalFiatValue) + Number(cryptoTotalValue);

        // ================================
        // Final Response
        // ================================
        return sendSuccess(res, {
            preferredCurrency: preferredCurrencyCode,
            fiatVault: sortedFiatVault,
            wallets: sortedWallets,
            tokenHoldings,
            totalWalletBalance: totalWalletBalance.toFixed(4),
        });
    } catch (error) {
        logger.error("getUserWalletDetails error:", error);
        return sendError(res, error, "Error fetching wallet details");
    }
}

/**
 * @swagger
 * /wallet/transactions:
 *   get:
 *     summary: Get recent wallet transactions
 *     description: Fetches recent wallet transactions for the authenticated user. Supports pagination and filtering by type, status, date range, and transaction category (crypto or fiat).
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of transactions per page
 *       - in: query
 *         name: fromDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Filter transactions created after this date
 *       - in: query
 *         name: toDate
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Filter transactions created before this date
 *       - in: query
 *         name: transactionType
 *         schema:
 *           type: string
 *           enum: [crypto, fiat]
 *           default: crypto
 *         description: Transaction category (crypto or fiat)
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           example: "DEPOSIT,WITHDRAWAL"
 *         description: |
 *           Comma-separated list of transaction types.
 *           - For crypto: DEPOSIT, WITHDRAWAL, TRANSFER, EXCHANGE, CONVERT, PURCHASE
 *           - For fiat: DEPOSIT, WITHDRAWAL, PURCHASE, REFUND, CONVERT
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           example: "COMPLETED"
 *         description: Transaction status filter (e.g., PENDING, COMPLETED, FAILED)
 *     responses:
 *       200:
 *         description: Recent wallet transactions fetched successfully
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
 *                   example: Recent wallet transactions fetched
 *                 data:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                       example: 2
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     transactionType:
 *                       type: string
 *                       example: "crypto"
 *                     transactions:
 *                       type: array
 *                       description: Array of transactions (crypto or fiat depending on `transactionType`)
 *                       items:
 *                         oneOf:
 *                           - type: object
 *                             description: Crypto transaction
 *                             properties:
 *                               id:
 *                                 type: string
 *                                 example: "cmf3yzgz900027408sn0o3cy0"
 *                               userId:
 *                                 type: string
 *                                 example: "cmer146vw0008bm0ain16nbef"
 *                               vaultId:
 *                                 type: string
 *                                 example: "cmer14diu000ibm0a5nu7zez0"
 *                               tokenNetworkId:
 *                                 type: string
 *                                 example: "cmer4i4iv003jbm3ydr9kz84d"
 *                               type:
 *                                 type: string
 *                                 example: "DEPOSIT"
 *                               status:
 *                                 type: string
 *                                 example: "COMPLETED"
 *                               amount:
 *                                 type: string
 *                                 example: "10"
 *                               fee:
 *                                 type: string
 *                                 nullable: true
 *                                 example: null
 *                               fireblocksTransactionId:
 *                                 type: string
 *                                 example: "0dbce643-a6d0-4cb3-af42-2d93ea4d7d10"
 *                               txHash:
 *                                 type: string
 *                                 example: "0x616fde6b7725201193853640d30ba977df3db1223cbf5fe56e551283f2f4281b"
 *                               sourceAddress:
 *                                 type: string
 *                                 example: "0xF745b439965c66425958159e91E7e04224Fed29D"
 *                               destinationAddress:
 *                                 type: string
 *                                 example: "0x40E6cc91C9d9cCBCeBBed7C45d8d2F8b8068E0B4"
 *                               createdAt:
 *                                 type: string
 *                                 format: date-time
 *                                 example: "2025-09-03T12:45:05.589Z"
 *                               updatedAt:
 *                                 type: string
 *                                 format: date-time
 *                                 example: "2025-09-03T12:45:05.589Z"
 *                               tokenNetwork:
 *                                 type: object
 *                                 properties:
 *                                   id:
 *                                     type: string
 *                                     example: "cmer4i4iv003jbm3ydr9kz84d"
 *                                   fireblocksAssetId:
 *                                     type: string
 *                                     example: "USDC_AVAX_FUJI"
 *                                   isActive:
 *                                     type: boolean
 *                                     example: true
 *                               vault:
 *                                 type: object
 *                                 properties:
 *                                   id:
 *                                     type: string
 *                                     example: "cmer14diu000ibm0a5nu7zez0"
 *                                   name:
 *                                     type: string
 *                                     example: "PRSP-user-cmer146vw0008bm0ain16nbef-vault"
 *                                   status:
 *                                     type: string
 *                                     example: "ACTIVE"
 *                           - type: object
 *                             description: Fiat transaction
 *                             properties:
 *                               id:
 *                                 type: string
 *                                 example: "cmf4zks2c0002bmjk30rc4q70"
 *                               userId:
 *                                 type: string
 *                                 example: "cmer146vw0008bm0ain16nbef"
 *                               type:
 *                                 type: string
 *                                 example: "DEPOSIT"
 *                               status:
 *                                 type: string
 *                                 example: "PENDING"
 *                               amount:
 *                                 type: string
 *                                 example: "950"
 *                               paymentMethod:
 *                                 type: string
 *                                 example: "BANK_TRANSFER"
 *                               referenceId:
 *                                 type: string
 *                                 nullable: true
 *                                 example: null
 *                               createdAt:
 *                                 type: string
 *                                 format: date-time
 *                                 example: "2025-09-04T05:49:25.909Z"
 *                               updatedAt:
 *                                 type: string
 *                                 format: date-time
 *                                 example: "2025-09-04T05:49:25.909Z"
 *                               currency:
 *                                 type: object
 *                                 properties:
 *                                   id:
 *                                     type: string
 *                                     example: "cmel62n1w000005jpibbohe56"
 *                                   code:
 *                                     type: string
 *                                     example: "USD"
 *                                   name:
 *                                     type: string
 *                                     example: "US Dollar"
 *                                   symbol:
 *                                     type: string
 *                                     example: "$"
 *                                   logoUrl:
 *                                     type: string
 *                                     nullable: true
 *                                     example: null
 *                                   isActive:
 *                                     type: boolean
 *                                     example: true
 *       400:
 *         description: Invalid transactionType or filters
 *       401:
 *         description: Unauthorized - missing or invalid token
 *       500:
 *         description: Internal Server Error
 */
export async function getUserRecentWalletTransactions(req, res) {
    try {
        const { userId } = req.user; // from auth middleware
        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        // Pagination
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Date filters
        let fromDate;
        let toDate;

        if (req.query.fromDate) {
            const parsed = new Date(req.query.fromDate);
            if (isNaN(parsed.getTime())) {
                return sendError(res, "Invalid fromDate", "fromDate must be a valid date", 400);
            }
            fromDate = parsed;
        }

        if (req.query.toDate) {
            const parsed = new Date(req.query.toDate);
            if (isNaN(parsed.getTime())) {
                return sendError(res, "Invalid toDate", "toDate must be a valid date", 400);
            }
            toDate = parsed;
        }

        if (fromDate && toDate && fromDate > toDate) {
            return sendError(res, "Invalid date range", "fromDate cannot be later than toDate", 400);
        }

        // Transaction type: crypto | fiat
        const transactionType = req.query.transactionType
            ? req.query.transactionType.toLowerCase()
            : "crypto"; // default crypto

        const allowedTypes = ["crypto", "fiat"];
        if (!allowedTypes.includes(transactionType)) {
            return sendError(res, "Invalid transactionType", "Must be 'crypto' or 'fiat'", 400);
        }

        // Common filters
        const dateFilter = {};
        if (fromDate) dateFilter.gte = fromDate;
        if (toDate) dateFilter.lte = toDate;

        if (transactionType === "crypto") {
            // Crypto-specific filters
            const typeFilter = req.query.type
                ? req.query.type.split(",").map((t) => t.trim().toUpperCase())

                : ["DEPOSIT", "WITHDRAWAL", "TRANSFER", "EXCHANGE", "CONVERT", "PURCHASE"];

            const statusFilter = req.query.status
                ? req.query.status.toUpperCase()
                : undefined;

            const where = {
                userId,
                type: { in: typeFilter },
            };
            if (statusFilter) where.status = statusFilter;
            if (Object.keys(dateFilter).length) where.createdAt = dateFilter;

            const [transactions, total] = await Promise.all([
                prisma.cryptoTransaction.findMany({
                    where,
                    include: {
                        tokenNetwork: {
                            include: {
                                token: true,
                                network: true,
                            },
                        },
                        vault: true,
                    },
                    orderBy: { createdAt: "desc" },
                    skip,
                    take: limit,
                }),
                prisma.cryptoTransaction.count({ where }),
            ]);

            const cleanTransactions = transactions.map((tx) => {
                const { metadata, ...rest } = tx;
                return rest;
            });

            return sendSuccess(res, {
                total,
                page,
                limit,
                transactionType: "crypto",
                transactions: cleanTransactions,
            }, "Recent crypto transactions fetched");
        }

        else if (transactionType === "fiat") {
            // Fiat-specific filters
            const typeFilter = req.query.type
                ? req.query.type.split(",").map((t) => t.trim().toUpperCase())
                : ["DEPOSIT", "WITHDRAWAL", "PURCHASE", "REFUND", "CONVERT"];

            const statusFilter = req.query.status
                ? req.query.status.toUpperCase()
                : undefined;

            const where = {
                userId,
                type: { in: typeFilter },
            };
            if (statusFilter) where.status = statusFilter;
            if (Object.keys(dateFilter).length) where.createdAt = dateFilter;

            const [transactions, total] = await Promise.all([
                prisma.fiatTransaction.findMany({
                    where,
                    include: {
                        currency: true,
                    },
                    orderBy: { createdAt: "desc" },
                    skip,
                    take: limit,
                }),
                prisma.fiatTransaction.count({ where }),
            ]);

            const cleanTransactions = transactions.map((tx) => {
                const { metadata, ...rest } = tx;
                return rest;
            });

            return sendSuccess(res, {
                total,
                page,
                limit,
                transactionType: "fiat",
                transactions: cleanTransactions,
            }, "Recent fiat transactions fetched");
        }

        else {
            return sendError(res, "Invalid transactionType", "Must be 'crypto' or 'fiat'", 400);
        }

    } catch (err) {
        return sendError(res, err, "Error fetching wallet transactions");
    }
}

/**
 * @swagger
 * /wallet/transactions/download:
 *   get:
 *     summary: Download user wallet transactions as CSV
 *     description: >
 *       Downloads the authenticated user's wallet transactions (crypto or fiat) in CSV format.  
 *       Supports filtering by date range, transaction type, and status.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: transactionType
 *         schema:
 *           type: string
 *           enum: [crypto, fiat]
 *           default: crypto
 *         description: Type of transaction history to export.
 *       - in: query
 *         name: fromDate
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-09-01"
 *         description: Filter transactions created on or after this date (ISO format).
 *       - in: query
 *         name: toDate
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-09-08"
 *         description: Filter transactions created on or before this date (ISO format).
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           example: "DEPOSIT,WITHDRAWAL"
 *         description: >
 *           Comma-separated list of transaction types to include.  
 *           - For crypto: `DEPOSIT, WITHDRAWAL, TRANSFER, EXCHANGE`  
 *           - For fiat: `DEPOSIT, WITHDRAWAL, PURCHASE, REFUND`
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           example: "PENDING"
 *         description: Filter transactions by status (e.g., PENDING, COMPLETED, FAILED).
 *     responses:
 *       200:
 *         description: CSV file with user transactions
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid input or unsupported transactionType
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Invalid transactionType"
 *                 message:
 *                   type: string
 *                   example: "Must be 'crypto' or 'fiat'"
 *       401:
 *         description: Unauthorized (missing or invalid JWT)
 *       404:
 *         description: No transactions found for given filters
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "No transactions found"
 *                 message:
 *                   type: string
 *                   example: "No transactions found for given filters"
 *       500:
 *         description: Internal Server Error
 */
export async function downloadUserWalletTransactionsCsv(req, res) {
    try {
        const { userId } = req.user; // from auth middleware
        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        // Date filters
        let fromDate;
        let toDate;

        if (req.query.fromDate) {
            const parsed = new Date(req.query.fromDate);
            if (isNaN(parsed.getTime())) {
                return sendError(res, "Invalid fromDate", "fromDate must be a valid date", 400);
            }
            fromDate = parsed;
        }

        if (req.query.toDate) {
            const parsed = new Date(req.query.toDate);
            if (isNaN(parsed.getTime())) {
                return sendError(res, "Invalid toDate", "toDate must be a valid date", 400);
            }
            toDate = parsed;
        }

        if (fromDate && toDate && fromDate > toDate) {
            return sendError(res, "Invalid date range", "fromDate cannot be later than toDate", 400);
        }

        // Transaction type: crypto | fiat
        const transactionType = req.query.transactionType
            ? req.query.transactionType.toLowerCase()
            : "crypto"; // default crypto

        // Common filters
        const dateFilter = {};
        if (fromDate) dateFilter.gte = fromDate;
        if (toDate) dateFilter.lte = toDate;

        let transactions = [];

        if (transactionType === "crypto") {
            const typeFilter = req.query.type
                ? req.query.type.split(",").map((t) => t.trim().toUpperCase())
                : ["DEPOSIT", "WITHDRAWAL", "TRANSFER", "EXCHANGE"];

            const statusFilter = req.query.status
                ? req.query.status.toUpperCase()
                : undefined;

            const where = {
                userId,
                type: { in: typeFilter },
            };
            if (statusFilter) where.status = statusFilter;
            if (Object.keys(dateFilter).length) where.createdAt = dateFilter;

            transactions = await prisma.cryptoTransaction.findMany({
                where,
                include: {
                    tokenNetwork: {
                        include: {
                            token: true,
                            network: true,
                        },
                    },
                    vault: true,
                },
                orderBy: { createdAt: "desc" },
            });

            transactions = transactions.map((tx) => ({
                id: tx.id,
                type: tx.type,
                status: tx.status,
                amount: tx.amount,
                token: tx.tokenNetwork?.token?.code || "",
                network: tx.tokenNetwork?.network?.code || "",
                vaultId: tx.vault?.id || "",
                createdAt: tx.createdAt,
                updatedAt: tx.updatedAt,
            }));
        }

        else if (transactionType === "fiat") {
            const typeFilter = req.query.type
                ? req.query.type.split(",").map((t) => t.trim().toUpperCase())
                : ["DEPOSIT", "WITHDRAWAL", "PURCHASE", "REFUND"];

            const statusFilter = req.query.status
                ? req.query.status.toUpperCase()
                : undefined;

            const where = {
                userId,
                type: { in: typeFilter },
            };
            if (statusFilter) where.status = statusFilter;
            if (Object.keys(dateFilter).length) where.createdAt = dateFilter;

            transactions = await prisma.fiatTransaction.findMany({
                where,
                include: {
                    currency: true,
                },
                orderBy: { createdAt: "desc" },
            });

            transactions = transactions.map((tx) => ({
                id: tx.id,
                type: tx.type,
                status: tx.status,
                amount: tx.amount,
                currency: tx.currency?.code || "",
                createdAt: tx.createdAt,
                updatedAt: tx.updatedAt,
            }));
        }

        else {
            return sendError(res, "Invalid transactionType", "Must be 'crypto' or 'fiat'", 400);
        }

        if (!transactions.length) {
            return sendError(res, "No transactions found", "No transactions found for given filters", 404);
        }

        // Convert to CSV
        const parser = new Parser();
        const csv = parser.parse(transactions);

        // Send CSV as file download
        res.header("Content-Type", "text/csv");
        res.attachment(`${transactionType}-transactions-${Date.now()}.csv`);
        return res.send(csv);

    } catch (error) {
        logger.error("downloadUserWalletTransactionsCsv error:", error);
        return sendError(res, error, "Error fetching wallet details");
    }
}

/**
 * @swagger
 * /wallet/crypto/transactions/{transactionId}:
 *   get:
 *     summary: Get crypto transaction details by ID
 *     description: Fetches details of a specific crypto transaction belonging to the authenticated user.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         description: The ID of the crypto transaction
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Successfully fetched crypto transaction details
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
 *                   example: "Fiat transaction fetched"
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "txn_12345"
 *                     type:
 *                       type: string
 *                       example: "DEPOSIT"
 *                     status:
 *                       type: string
 *                       example: "COMPLETED"
 *                     amount:
 *                       type: number
 *                       format: float
 *                       example: 0.5
 *                     tokenNetwork:
 *                       type: object
 *                       properties:
 *                         token:
 *                           type: object
 *                           properties:
 *                             code:
 *                               type: string
 *                               example: "BTC"
 *                         network:
 *                           type: object
 *                           properties:
 *                             code:
 *                               type: string
 *                               example: "BTC_MAINNET"
 *                     vault:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "vault_001"
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-27T12:34:56.789Z"
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-27T12:34:56.789Z"
 *       400:
 *         description: Transaction ID missing
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Transaction not found
 *       500:
 *         description: Error fetching wallet details
 */
export async function getCryptoTransactionDetailsById(req, res) {
    try {
        const { transactionId } = req.params;
        const { userId } = req.user; // from auth middleware
        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }
        if (!transactionId) {
            return sendError(res, "Transaction ID required", "transactionId is required", 400);
        }
        const transaction = await prisma.cryptoTransaction.findFirst({
            where: { id: transactionId, userId },
            include: {
                tokenNetwork: {
                    include: {
                        token: true,
                        network: true,
                    },
                },
                vault: true,
            },
        });

        if (!transaction) {
            return sendError(res, "Transaction not found", "Transaction not found", 404);
        }

        return sendSuccess(res, transaction, "Fiat transaction fetched");
    } catch (error) {
        logger.error("getTranscationDetailsById error:", error);
        return sendError(res, error, "Error fetching wallet details");
    }
}

/**
 * @swagger
 * /wallet/fiat/transactions/{transactionId}:
 *   get:
 *     summary: Get fiat transaction details by ID
 *     description: Fetches details of a specific fiat transaction belonging to the authenticated user.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         description: The ID of the fiat transaction
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Successfully fetched fiat transaction details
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
 *                   example: "Fiat transaction fetched"
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "fiat_txn_12345"
 *                     type:
 *                       type: string
 *                       example: "DEPOSIT"
 *                     status:
 *                       type: string
 *                       example: "COMPLETED"
 *                     amount:
 *                       type: number
 *                       format: float
 *                       example: 1000.50
 *                     currency:
 *                       type: object
 *                       properties:
 *                         code:
 *                           type: string
 *                           example: "USD"
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-27T12:34:56.789Z"
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-27T12:34:56.789Z"
 *       400:
 *         description: Transaction ID missing
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Transaction not found
 *       500:
 *         description: Error fetching wallet details
 */
export async function getFiatTransactionDetailsById(req, res) {
    try {
        const { transactionId } = req.params;
        const { userId } = req.user; // from auth middleware
        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }
        if (!transactionId) {
            return sendError(res, "Transaction ID required", "transactionId is required", 400);
        }
        const transaction = await prisma.fiatTransaction.findFirst({
            where: { id: transactionId, userId },
            include: {
                currency: true,
            },
        });

        if (!transaction) {
            return sendError(res, "Transaction not found", "Transaction not found", 404);
        }

        return sendSuccess(res, transaction, "Fiat transaction fetched");
    } catch (error) {
        logger.error("getTranscationDetailsById error:", error);
        return sendError(res, error, "Error fetching wallet details");
    }
}

/**
 * @swagger
 * /wallet/fiat/bank-transfer:
 *   post:
 *     summary: Add fiat money using bank transfer
 *     description: |
 *       Initiates a bank transfer deposit into the user's wallet.  
 *       A pending transaction is created until the transfer is confirmed externally.  
 *       
 *       You can either:
 *       - Pass a **bankAccountId** of a saved bank account, OR
 *       - Provide full **bankAccount** details if no saved account exists.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currencyId
 *               - amount
 *             properties:
 *               currencyId:
 *                 type: string
 *                 example: "usd_12345"
 *                 description: The ID of the fiat currency (from SupportedCurrency).
 *               amount:
 *                 type: number
 *                 example: 500
 *                 description: Amount to deposit (must be greater than 0).
 *               bankAccountId:
 *                 type: string
 *                 nullable: true
 *                 example: "bank_acc_98765"
 *                 description: ID of a previously linked bank account. Required if `bankAccount` is not provided.
 *               bankAccount:
 *                 type: object
 *                 nullable: true
 *                 description: Full bank account details (required if `bankAccountId` is not provided).
 *                 properties:
 *                   bankName:
 *                     type: string
 *                     example: "Chase Bank"
 *                   accountType:
 *                     type: string
 *                     example: "Checking"
 *                   accountNumber:
 *                     type: string
 *                     example: "123456789"
 *                   accountHolderName:
 *                     type: string
 *                     example: "John Doe"
 *                   bankCountry:
 *                     type: string
 *                     example: "USA"
 *                   swiftCode:
 *                     type: string
 *                     example: "CHASUS33"
 *                   bankAddress:
 *                     type: string
 *                     example: "270 Park Ave, New York, NY"
 *                   isNostroAccount:
 *                     type: boolean
 *                     example: true
 *                   nostroBankName:
 *                     type: string
 *                     example: "Citibank"
 *                   nostroBankAccountNumber:
 *                     type: string
 *                     example: "987654321"
 *                   nostroAccountNumber:
 *                     type: string
 *                     example: "987654321"
 *                   nostroBankswiftCode:
 *                     type: string
 *                     example: "CITIUS33"
 *                   nostroBankswiftFee:
 *                     type: number
 *                     example: 25.00
 *                   nostroBankCountry:
 *                     type: string
 *                     example: "USA"
 *                   nostroBankAddress:
 *                     type: string
 *                     example: "399 Park Avenue, New York, NY 10022"
 *     responses:
 *       200:
 *         description: Bank transfer initiated successfully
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
 *                   example: Bank transfer initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     transactionId:
 *                       type: string
 *                       example: "txn_123456"
 *                     status:
 *                       type: string
 *                       example: "PENDING"
 *                     currency:
 *                       type: string
 *                       example: "USD"
 *                     amount:
 *                       type: string
 *                       example: "500.00"
 *                     method:
 *                       type: string
 *                       example: "Bank Transfer"
 *                     bankName:
 *                       type: string
 *                       example: "Chase Bank"
 *                     accountNumber:
 *                       type: string
 *                       example: "****5678"
 *                     swiftCode:
 *                       type: string
 *                       example: "CHASUS33"
 *                     beneficiaryName:
 *                       type: string
 *                       example: "John Doe"
 *                     beneficiaryAddress:
 *                       type: string
 *                       example: "New York, NY"
 *                     isNostroAccount:
 *                       type: boolean
 *                       example: true
 *                     nostroBankName:
 *                       type: string
 *                       example: "Citibank"
 *                     nostroBankAccountNumber:
 *                       type: string
 *                       example: "****9876"
 *                     nostroAccountNumber:
 *                       type: string
 *                       example: "****9876"
 *                     nostroBankswiftCode:
 *                       type: string
 *                       example: "CITIUS33"
 *                     nostroBankswiftFee:
 *                       type: number
 *                       example: 25.00
 *                     nostroBankCountry:
 *                       type: string
 *                       example: "USA"
 *                     nostroBankAddress:
 *                       type: string
 *                       example: "399 Park Avenue, New York, NY 10022"
 *                     transactionStatus:
 *                       type: string
 *                       example: "Pending"
 *                     estimatedProcessingTime:
 *                       type: string
 *                       example: "1–3 Business Days"
 *                     message:
 *                       type: string
 *                       example: "Bank transfer initiated. Please complete the transfer from your bank."
 *       400:
 *         description: Invalid input or unsupported currency/bank account
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Invalid input"
 *                 message:
 *                   type: string
 *                   example: "currencyId, amount, and bankAccountId or bankAccount are required"
 *       401:
 *         description: Unauthorized (missing or invalid JWT)
 *       500:
 *         description: Internal Server Error
 */
export async function addFiatMoneyFromBankTransfer(req, res) {
    try {
        const userId = req.user?.userId;
        const {
            currencyId,
            amount,
            bankAccountId,
            bankAccount
        } = req.body;

        if (!currencyId || !amount) {
            return sendError(res, 'currencyId and amount are required', 'Invalid input', 400);
        }

        if (!userId) {
            return sendError(res, 'Missing user ID', 'Unauthorized', 401);
        }

        if (isNaN(amount) || Number(amount) <= 0) {
            return sendError(res, 'Invalid amount', 'Invalid amount', 400);
        }

        const currency = await prisma.supportedCurrency.findUnique({
            where: { id: currencyId },
        });

        if (!currency) {
            return sendError(res, 'Unsupported currency', 'Currency not found', 400);
        }

        let bankAccountMeta = {};

        if (bankAccountId) {
            // Case 1: Existing saved account
            const savedBankAccount = await getBankAccountById(bankAccountId, userId);
            if (!savedBankAccount) {
                return sendError(res, "Bank account not found", "Invalid bank account", 400);
            }

            if (savedBankAccount.seonSecurityScore < 80) {
                return sendError(
                    res,
                    "Please verify your bank account before proceeding",
                    "Bank account not verified",
                    400
                );
            }

            bankAccountMeta = {
                bankAccountId: savedBankAccount.id,
                bankName: savedBankAccount.bankName,
                accountHolderName: savedBankAccount.accountHolderName,
                accountNumber: savedBankAccount.maskedAccountNumber,
                swiftCode: savedBankAccount.swiftCode,
                beneficiaryName: savedBankAccount.accountHolderName,
                beneficiaryAddress: savedBankAccount.bankAddress,
                isNostroAccount: savedBankAccount.isNostroAccount,
                nostroBankName: savedBankAccount.nostroBankName,
                nostroBankAccountNumber: savedBankAccount.nostroBankAccountNumber,
                nostroAccountNumber: savedBankAccount.nostroAccountNumber,
                nostroBankswiftCode: savedBankAccount.nostroBankswiftCode,
                nostroBankswiftFee: savedBankAccount.nostroBankswiftFee,
                nostroBankCountry: savedBankAccount.nostroBankCountry,
                nostroBankAddress: savedBankAccount.nostroBankAddress,
            };
        } else {
            // Case 2: Frontend passed raw details → only use them in metadata
            if (!bankAccount) {
                return sendError(
                    res,
                    "If no bankAccountId is provided, bankAccount object is required",
                    "Invalid input",
                    400
                );
            }

            const validation = await validateBankAccountTrnxData(bankAccount);
            if (!validation.valid) {
                return sendError(res, validation.message, "Bank Account Validation failed", 400);
            }

            const {
                bankName,
                accountType,
                accountNumber,
                accountHolderName,
                bankCountry,
                swiftCode,
                bankAddress,
                isNostroAccount,
                nostroBankName,
                nostroBankAccountNumber,
                nostroAccountNumber,
                nostroBankswiftCode,
                nostroBankswiftFee,
                nostroBankCountry,
                nostroBankAddress,

            } = bankAccount;


            bankAccountMeta = {
                bankName,
                accountType,
                accountHolderName,
                accountNumber,
                bankCountry,
                swiftCode: swiftCode || null,
                beneficiaryName: accountHolderName,
                beneficiaryAddress: bankAddress,
                isNostroAccount: isNostroAccount || false,
                nostroBankName: nostroBankName || null,
                nostroBankAccountNumber: nostroBankAccountNumber || null,
                nostroAccountNumber: nostroAccountNumber || null,
                nostroBankswiftCode: nostroBankswiftCode || null,
                nostroBankswiftFee: nostroBankswiftFee || null,
                nostroBankCountry: nostroBankCountry || null,
                nostroBankAddress: nostroBankAddress || null,
            };
        }

        // Ensure the user has a Fiat Vault
        let fiatVault = await prisma.userFiatVault.findUnique({
            where: { userId },
        });

        if (!fiatVault) {
            fiatVault = await prisma.userFiatVault.create({ data: { userId } });
        }

        // Create a PENDING transaction record
        const transaction = await createFiatTransaction({
            userId,
            vaultId: fiatVault.id,
            type: 'DEPOSIT',
            status: 'PENDING',
            amount: new Prisma.Decimal(amount),
            currencyId: currency.id,
            paymentMethod: 'BANK_TRANSFER',
            metadata: bankAccountMeta,
        });

        // In a real-world scenario, here we would integrate with a payment gateway or banking API
        // to initiate the actual bank transfer. For this example, we'll assume it's done externally.

        // Build response payload
        const responsePayload = {
            transactionId: transaction.id,
            status: transaction.status,
            currency: currency.code,
            amount: transaction.amount.toString(),
            method: 'Bank Transfer',
            ...bankAccountMeta,
            transactionStatus: 'Pending',
            estimatedProcessingTime: '1–3 Business Days',
            message: 'Bank transfer initiated. Please complete the transfer from your bank.',
        };

        return sendSuccess(res, responsePayload, 'Bank transfer initiated');
    } catch (error) {
        logger.error('addFiatMoneyFromBankTransfer error:', error);
        return sendError(
            res,
            error.message || 'Internal Server Error',
            'Failed to initiate bank transfer',
            500
        );
    }
}

/**
 * @swagger
 * /wallet/fiat/card:
 *   post:
 *     summary: Add fiat money using a card (saved or new)
 *     description: |
 *       Initiates a deposit into the user's wallet using a saved card (`cardId`) or raw card details (`card` object).  
 *       A pending transaction is created until the payment is confirmed externally.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currencyId
 *               - amount
 *             properties:
 *               currencyId:
 *                 type: string
 *                 example: "usd_12345"
 *                 description: The ID of the fiat currency (from SupportedCurrency).
 *               amount:
 *                 type: number
 *                 example: 250
 *                 description: Amount to deposit (must be greater than 0).
 *               cardId:
 *                 type: string
 *                 example: "card_abc123"
 *                 description: ID of the saved card. Required if `card` object is not provided.
 *               card:
 *                 type: object
 *                 description: Raw card details (only required if no `cardId` is provided).
 *                 properties:
 *                   cardNumber:
 *                     type: string
 *                     example: "4111111111111111"
 *                   cvv:
 *                     type: string
 *                     example: "234"
 *                   cardHolderName:
 *                     type: string
 *                     example: "John Doe"
 *                   expiryMonth:
 *                     type: integer
 *                     example: 12
 *                   expiryYear:
 *                     type: integer
 *                     example: 2028
 *                   cardType:
 *                     type: string
 *                     example: "VISA"
 *     responses:
 *       200:
 *         description: Card deposit initiated successfully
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
 *                   example: Card deposit initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     transactionId:
 *                       type: string
 *                       example: "txn_7890"
 *                     status:
 *                       type: string
 *                       example: "PENDING"
 *                     amount:
 *                       type: string
 *                       example: "250"
 *                     currency:
 *                       type: string
 *                       example: "USD"
 *                     method:
 *                       type: string
 *                       example: "Card"
 *                     transactionStatus:
 *                       type: string
 *                       example: "Pending"
 *                     estimatedProcessingTime:
 *                       type: string
 *                       example: "Instant to 1 Business Day"
 *                     card:
 *                       type: object
 *                       properties:
 *                         cardType:
 *                           type: string
 *                           example: "VISA"
 *                         cardHolderName:
 *                           type: string
 *                           example: "John Doe"
 *                         last4Digits:
 *                           type: string
 *                           example: "1111"
 *                         expiryMonth:
 *                           type: integer
 *                           example: 12
 *                         expiryYear:
 *                           type: integer
 *                           example: 2028
 *                     message:
 *                       type: string
 *                       example: "Card deposit initiated. Please wait for processing."
 *       400:
 *         description: Invalid input or unsupported currency/card
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Invalid input"
 *                 message:
 *                   type: string
 *                   example: "currencyId, amount, and cardId or card object are required"
 *       401:
 *         description: Unauthorized (missing or invalid JWT)
 *       500:
 *         description: Internal Server Error
 */
export async function addFiatMoneyFromCard(req, res) {
    try {
        const userId = req.user?.userId;
        const { currencyId, amount, cardId, card } = req.body;

        if (!currencyId || !amount) {
            return sendError(res, 'currencyId and amount are required', 'Invalid input', 400);
        }

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Missing user ID', 401);
        }

        if (isNaN(amount) || Number(amount) <= 0) {
            return sendError(res, 'Invalid amount', 'Invalid amount', 400);
        }

        const currency = await prisma.supportedCurrency.findUnique({
            where: { id: currencyId },
        });

        if (!currency) {
            return sendError(res, 'Unsupported currency', 'Currency not found', 400);
        }

        let cardMeta = {};

        if (cardId) {
            // Case 1: Existing saved card
            const savedCard = await getDecryptedCard(cardId, userId);
            if (!savedCard) {
                return sendError(res, "Card not found", "Invalid Card", 400);
            }

            if (savedCard.seonSecurityScore < 80) {
                return sendError(
                    res,
                    "Please verify your card before proceeding",
                    "Card not verified",
                    400
                );
            }

            cardMeta = {
                cardId: savedCard.id,
                cardNumber: savedCard.cardNumber,
                cvv: savedCard.cvv,
                cardHolderName: savedCard.cardHolderName,
                expiryMonth: savedCard.expiryMonth,
                expiryYear: savedCard.expiryYear,
                cardType: savedCard.cardType,
            };
        } else {
            // Case 2: Frontend passed raw card details
            if (!card) {
                return sendError(
                    res,
                    "If no cardId is provided, card object is required",
                    "Invalid input",
                    400
                );
            }

            const validation = await validateCardTrnxData(card);
            if (!validation.valid) {
                return sendError(res, validation.message, "Card Validation failed", 400);
            }

            const {
                cardNumber,
                cvv,
                cardHolderName,
                expiryMonth,
                expiryYear,
                cardType,
            } = card;

            cardMeta = {
                cardNumber,
                cvv,
                cardHolderName,
                expiryMonth,
                expiryYear,
                cardType,
            };
        }

        // Ensure user has a Fiat Vault
        let fiatVault = await prisma.userFiatVault.findUnique({
            where: { userId },
        });

        if (!fiatVault) {
            fiatVault = await prisma.userFiatVault.create({ data: { userId } });
        }

        // Optional: get current session for fraud-tracking
        const sessions = await prisma.userSession.findMany({
            where: { userId },
            orderBy: { lastActive: 'desc' },
        });
        const latestSession = sessions.length > 0 ? sessions[0] : null;
        const currentSession = latestSession ? latestSession.id : null;

        // Create a PENDING transaction record
        const transaction = await createFiatTransaction({
            userId,
            vaultId: fiatVault.id,
            type: 'DEPOSIT',
            status: 'PENDING',
            amount: new Prisma.Decimal(amount),
            currencyId: currency.id,
            paymentMethod: 'CARD',
            metadata: cardMeta,
            sessionId: currentSession,
        });

        // In a real-world scenario, here we would integrate with a payment gateway or banking API
        // to initiate the actual bank transfer. For this example, we'll assume it's done externally.

        const responsePayload = {
            transactionId: transaction.id,
            status: transaction.status,
            currency: currency.code,
            amount: transaction.amount.toString(),
            method: 'Card',
            transactionStatus: 'Pending',
            estimatedProcessingTime: 'Instant to 1 Business Day',
            message: 'Card deposit initiated. Please wait for processing.',
            card: {
                cardType: cardMeta.cardType,
                cardHolderName: cardMeta.cardHolderName,
                last4Digits: cardMeta.last4Digits,
                expiryMonth: cardMeta.expiryMonth,
                expiryYear: cardMeta.expiryYear,
            }
        };


        return sendSuccess(res, responsePayload, 'Card deposit initiated');
    } catch (error) {
        logger.error('addFiatMoneyFromCard error:', error);
        return sendError(
            res,
            error.message || 'Internal Server Error',
            'Failed to initiate card deposit',
            500
        );
    }
}

/**
 * @swagger
 * /wallet/fiat-transfer/complete:
 *   post:
 *     summary: Confirm a bank transfer deposit
 *     description: Confirms a pending bank transfer transaction and updates the user's fiat wallet balance.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - transactionId
 *             properties:
 *               transactionId:
 *                 type: string
 *                 example: "txn_123456"
 *                 description: The ID of the pending fiat transaction.
 *     responses:
 *       200:
 *         description: Bank transfer confirmed and wallet balance updated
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
 *                   example: Bank transfer confirmed and wallet updated
 *                 data:
 *                   type: object
 *                   properties:
 *                     transactionId:
 *                       type: string
 *                       example: "txn_123456"
 *                     status:
 *                       type: string
 *                       example: "SUCCESS"
 *                     amount:
 *                       type: string
 *                       example: "500.00"
 *                     currencyId:
 *                       type: string
 *                       example: "usd_123"
 *                     newBalance:
 *                       type: string
 *                       example: "1500.00"
 *       400:
 *         description: Invalid request (missing transactionId or wrong status)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Invalid transaction status"
 *                 message:
 *                   type: string
 *                   example: "Transaction is already SUCCESS"
 *       401:
 *         description: Unauthorized (missing or invalid JWT)
 *       404:
 *         description: Transaction not found
 *       500:
 *         description: Internal Server Error
 */
export async function confirmBankTransfer(req, res) {
    try {
        const { userId } = req.user;
        const { transactionId } = req.body;

        if (!transactionId) {
            return sendError(res, 'Missing transactionId', 'transactionId is required', 400);
        }

        const tx = await prisma.fiatTransaction.findUnique({
            where: { id: transactionId },
        });

        if (!tx) {
            return sendError(res, 'Transaction not found', 'Invalid transactionId', 404);
        }

        if (tx.status !== 'PENDING') {
            return sendError(
                res,
                'Invalid transaction status',
                `Transaction is already ${tx.status}`,
                400
            );
        }

        // Ensure the user's Fiat Vault exists
        let fiatVault = await prisma.userFiatVault.findUnique({
            where: { userId: tx.userId },
        });

        if (!fiatVault) {
            fiatVault = await prisma.userFiatVault.create({
                data: { userId: tx.userId },
            });
        }

        // Decide which holding field to increment
        let holdingUpdate = { amount: { increment: tx.amount } };

        switch (tx.paymentMethod) {
            case 'BANK_TRANSFER':
                holdingUpdate.banktransferHoldings = { increment: tx.amount };
                break;
            case 'CARD':
                holdingUpdate.cardHoldings = { increment: tx.amount };
                break;
            case 'APPLE_PAY':
                holdingUpdate.applePayHoldings = { increment: tx.amount };
                break;
            default:
                // fallback only increments main amount
                break;
        }

        // Run in a transaction (atomic)
        const [updatedTx, updatedHolding] = await prisma.$transaction([
            prisma.fiatTransaction.update({
                where: { id: transactionId },
                data: { status: 'COMPLETED' },
            }),
            prisma.fiatHolding.upsert({
                where: {
                    vaultId_currencyId: {
                        vaultId: fiatVault.id,
                        currencyId: tx.currencyId,
                    },
                },
                update: holdingUpdate,
                create: {
                    vaultId: fiatVault.id,
                    currencyId: tx.currencyId,
                    amount: tx.amount,
                    banktransferHoldings: tx.paymentMethod === 'BANK_TRANSFER' ? tx.amount : 0,
                    cardHoldings: tx.paymentMethod === 'CARD' ? tx.amount : 0,
                    applePayHoldings: tx.paymentMethod === 'APPLE_PAY' ? tx.amount : 0,
                },
            }),
        ]);

        return sendSuccess(
            res,
            {
                transactionId: updatedTx.id,
                status: updatedTx.status,
                amount: updatedTx.amount.toString(),
                currencyId: updatedTx.currencyId,
                newBalance: updatedHolding.amount.toString(),
                method: tx.paymentMethod,
            },
            'Fiat transaction confirmed and vault updated'
        );
    } catch (error) {
        logger.error('confirmBankTransfer error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to confirm transfer', 500);
    }
}

// CRYPTO DESPOSIT
/**
 * @swagger
 * /wallet/supported-assets:
 *   get:
 *     summary: Get supported assets and their networks
 *     description: Fetch a list of all active supported tokens along with their available active networks.
 *     tags:
 *       - wallet
 *     responses:
 *       200:
 *         description: Supported assets fetched successfully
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
 *                   example: Supported assets fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     tokens:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             example: cmer4j516007pbm3ykcn4bezm
 *                           code:
 *                             type: string
 *                             example: USDC
 *                           name:
 *                             type: string
 *                             example: USD Coin
 *                           symbol:
 *                             type: string
 *                             example: USDC
 *                           logoUrl:
 *                             type: string
 *                             example: https://assets.example.com/usdc.png
 *                           networks:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 id:
 *                                   type: string
 *                                   example: cmer4j516007pbm3ykcn4bezn
 *                                 code:
 *                                   type: string
 *                                   example: ETH
 *                                 name:
 *                                   type: string
 *                                   example: Ethereum
 *                                 fireblocksAssetSuffix:
 *                                   type: string
 *                                   example: ETH
 *                                 logoUrl:
 *                                   type: string
 *                                   example: https://assets.example.com/eth.png
 *                                 fireblocksAssetId:
 *                                   type: string
 *                                   example: ETH_USDC
 *       500:
 *         description: Failed to fetch supported assets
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
 *                   example: Failed to fetch supported assets
 *                 error:
 *                   type: string
 *                   example: Internal Server Error
 */
export async function getSupportedAssetsAndNetworks(req, res) {
    try {
        const tokens = await prisma.supportedToken.findMany({
            where: { isActive: true },
            include: {
                tokenNetworks: {
                    where: { isActive: true },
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
            networks: token.tokenNetworks
                .filter(tn => tn.network?.isActive)
                .map(tn => ({
                    id: tn.network.id,
                    code: tn.network.code,
                    name: tn.network.name,
                    fireblocksAssetSuffix: tn.network.fireblocksAssetSuffix,
                    logoUrl: tn.network.logoUrl,
                    fireblocksAssetId: tn.fireblocksAssetId,
                })),
        }));

        return sendSuccess(res, { tokens: result }, "Supported assets fetched successfully");
    } catch (error) {
        logger.error("getSupportedAssetsAndNetworks error:", error);
        return sendError(
            res,
            error.message || "Internal Server Error",
            "Failed to fetch supported assets",
            500
        );
    }
}

/**
 * @swagger
 * /wallet/receive-address:
 *   post:
 *     summary: Generate or fetch a receiving address for the user
 *     description: Creates or retrieves a wallet address for the given token and network. Returns the wallet address and a QR code.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - tokenId
 *               - networkId
 *             properties:
 *               tokenId:
 *                 type: string
 *                 example: "usdt"
 *               networkId:
 *                 type: string
 *                 example: "ethereum"
 *     responses:
 *       200:
 *         description: Wallet address generated successfully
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
 *                   example: User wallet created successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "cmerb4van0002bmoum29zqgug"
 *                     userVaultId:
 *                       type: string
 *                       example: "cmer14diu000ibm0a5nu7zez0"
 *                     tokenNetworkId:
 *                       type: string
 *                       example: "cmer4j516007pbm3ykcn4bezm"
 *                     address:
 *                       type: string
 *                       example: "0x1234567890abcdef1234567890abcdef12345678"
 *                     qrCode:
 *                       type: string
 *                       format: uri
 *                       example: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
 *       400:
 *         description: Validation error (missing tokenId or networkId)
 *       401:
 *         description: Unauthorized (missing or invalid JWT)
 *       404:
 *         description: Token or network not supported
 *       500:
 *         description: Internal server error
 */
export async function getReceivingAddress(req, res) {
    try {
        const { userId } = req.user || {};
        const { tokenId, networkId } = req.body || {};

        if (!userId) {
            return sendError(res, "Unauthorized", "User authentication required", 401);
        }
        if (!tokenId || !networkId) {
            return sendError(res, "Validation Error", "tokenId and networkId are required", 400);
        }

        let tokenNetwork;
        try {
            tokenNetwork = await getTokenNetwork(tokenId, networkId);
        } catch (err) {
            logger.error("getTokenNetwork failed:", err);
            return sendError(res, "Database Error", "Failed to fetch token-network mapping", 500);
        }

        if (!tokenNetwork) {
            return sendError(res, "Not Found", "Token or network not supported", 404);
        }

        let wallet;
        try {
            wallet = await createUserWallet(userId, tokenNetwork.id);
        } catch (err) {
            logger.error("createUserWallet failed:", err);
            return sendError(res, err.message || "Internal Server Error", 'Could not create wallet', 500);
        }

        let qrCode;
        try {
            qrCode = await qrcode.toDataURL(wallet.address);
        } catch (err) {
            logger.error("QRCode generation failed:", err);
            qrCode = null; // still return wallet address if QR fails
        }

        return sendSuccess(res, {
            ...wallet,
            address: wallet.address,
            qrCode
        }, "User wallet created successfully");
    } catch (error) {
        logger.error("Unhandled error in createUserWalletAccount:", error);
        return sendError(res, error.message || "Internal Server Error", "Unexpected error occurred", 500);
    }
}

export async function fireblockCryptoWebhook(req, res) {
    try {
        const event = req.body;

        if (!event || !event.data) {
            return sendError(res, "Bad Request", "Invalid payload", 400);
        }

        const { data } = event;

        // Only handle completed transaction status updates of type RECEIVE
        if (data.status !== "COMPLETED") {
            return sendSuccess(res, null, "Event ignored");
        }

        // 🚨 Ignore internal transfers to Admin Vault
        if (data?.destination?.name === "Admin Vault") {
            return sendSuccess(res, null, "Admin Vault transfer ignored");
        }

        if (event.data.extraParameters) {
            const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findFirst({
                where: {
                    id: event.data.extraParameters.customerRefId
                }
            });
            if (withdrawalRequest && withdrawalRequest.requestType === 'WITHDRAW') {
                return withdrawalRequestHandler(res, withdrawalRequest, event);
            }
        }

        const {
            assetId,
            destinationAddress,
            amountInfo,
            id: fireblocksTransactionId,
            sourceAddress,
        } = data;

        if (!assetId || !destinationAddress || !amountInfo?.amount) {
            return sendError(res, "Bad Data", "Missing assetId, address, or amount", 400);
        }

        const amount = parseFloat(amountInfo.amount);
        if (isNaN(amount)) {
            return sendError(res, "Invalid Amount", "Amount could not be parsed", 400);
        }

        // Step 1: Check for duplicate transaction
        const existingTx = await prisma.cryptoTransaction.findFirst({
            where: {
                metadata: {
                    path: ['fireblocksTransactionId'],
                    equals: fireblocksTransactionId
                }
            }
        });


        if (existingTx) {
            return sendSuccess(res, null, "Transaction already processed");
        }

        // Step 2: Resolve TokenNetwork by Fireblocks assetId
        const tokenNetwork = await prisma.tokenNetwork.findFirst({
            where: {
                fireblocksAssetId: assetId
            },
            include: {
                token: true,
                network: true,
            },
        });

        if (!tokenNetwork) {
            return sendError(
                res,
                "Unsupported Asset",
                `No mapping found for assetId ${assetId}`,
                400
            );
        }

        // Step 3: Find User Vault by destination address
        const userWallet = await prisma.Wallet.findFirst({
            where: {
                address: destinationAddress,
                tokenNetworkId: tokenNetwork.id,
            },
            include: {
                userVault: true,
            },
        });
        if (!userWallet) {
            return sendError(
                res,
                "Wallet Not Found",
                `No user wallet found for address ${destinationAddress}`,
                404
            );
        }

        // Step 4: Record user transaction
        const netAmount = parseFloat(data.amountInfo?.netAmount || amountInfo.amount);
        if (isNaN(netAmount)) {
            return sendError(res, "Invalid Net Amount", "Net amount could not be parsed", 400);
        }


        // Fetch all current sessions
        const sessions = await prisma.userSession.findMany({
            where: { userId: userWallet.userVault.userId },
            orderBy: { lastActive: 'desc' },
        });

        const latestSesion = sessions.length > 0 ? sessions[0] : null;
        const currentSession = latestSesion ? latestSesion.id : null;
        // console.log(currentSession);

        const userTx = await createTransaction({
            userId: userWallet.userVault.userId,
            vaultId: userWallet.userVault.id,
            tokenNetworkId: tokenNetwork.id,
            type: "DEPOSIT",
            status: "COMPLETED",
            amount: new Decimal(netAmount),
            fireblocksTransactionId,
            txHash: data.txHash || null,
            sourceAddress,
            destinationAddress,
            metadata: { webhookEvent: event },
            sessionId: currentSession,
        });

        // Step 5: Update Wallet balance
        await prisma.wallet.update({
            where: { id: userWallet.id },
            data: {
                amount: {
                    increment: new Decimal(netAmount), // Add netAmount to wallet
                },
            },
        });

        // Step 5.1: If token is PROSPERA, update TokenHoldings.liquidTokens
        if (tokenNetwork.token.code === "PUSD") {
            await prisma.tokenHoldings.upsert({
                where: { userId: userWallet.userVault.userId },
                create: {
                    userId: userWallet.userVault.userId,
                    liquidTokens: new Decimal(netAmount),
                },
                update: {
                    liquidTokens: { increment: new Decimal(netAmount) },
                },
            });
            console.log(`Updated liquidTokens for user ${userWallet.userVault.userId} by ${netAmount}`);
        }

        // Step 6: Move assets into Admin Vault
        const fbTx = await moveAssetsToAdminVault(userTx.id);

        return sendSuccess(res, { userTx, fbTx }, "Transaction recorded and moved to Admin Vault");

    } catch (error) {
        logger.error("fireblockCryptoWebhook error:", error);
        return sendError(res, error.message || "Internal Server Error", "Failed to process webhook", 500);

    }
}

export async function fireblockCryptoWebhookV2(req, res) {
    try {
        const event = req.body;

        if (!event || !event.data) {
            return sendError(res, "Bad Request", "Invalid payload", 400);
        }

        const { data } = event;

        if (data.status !== "COMPLETED") {
            return sendSuccess(res, null, "Event ignored");
        }

        if (data?.destination?.name === "Admin Vault") {
            return sendSuccess(res, null, "Admin Vault transfer ignored");
        }

        //  Handle extraParameters first (withdrawal or token purchase)
        if (data.extraParameters?.customerRefId) {
            const refId = data.extraParameters.customerRefId;

            // Check if it’s a withdrawal
            const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
                where: { id: refId },
            });
            if (withdrawalRequest) {
                return withdrawalRequestHandler(res, withdrawalRequest, event);
            }

            // Step 3: Match destinationAddress + assetId to find TokenPurchase or Wallet
            // First, check if this is a TokenPurchase deposit
            const tokenPurchase = await prisma.tokenPurchase.findFirst({
                where: {
                    depositAddress: destinationAddress,
                    tokenNetworkId: tokenNetwork.id,
                    status: "PENDING",
                },
                include: {
                    user: { include: { vault: true } },
                    tokenNetwork: true,
                },
            });

            if (tokenPurchase) {
                return tokenPurchaseHandler(res, tokenPurchase, event);
            }
        }

        //  Generic deposit fallback
        return await handleGenericDeposit(data, event, res);

    } catch (error) {
        logger.error("fireblockCryptoWebhook error:", error);
        return sendError(res, error.message || "Internal Server Error", "Failed to process webhook", 500);
    }
}

async function handleGenericDeposit(data, event, res) {
    const { assetId, destinationAddress, amountInfo, id: fireblocksTransactionId, sourceAddress } = data;

    if (!assetId || !destinationAddress || !amountInfo?.amount) {
        return sendError(res, "Bad Data", "Missing assetId, address, or amount", 400);
    }

    const amount = parseFloat(amountInfo.amount);
    if (isNaN(amount)) {
        return sendError(res, "Invalid Amount", "Amount could not be parsed", 400);
    }

    // Check for duplicate transaction
    const existingTx = await prisma.cryptoTransaction.findFirst({
        where: {
            metadata: {
                path: ['fireblocksTransactionId'],
                equals: fireblocksTransactionId
            }
        }
    });

    if (existingTx) {
        return sendSuccess(res, null, "Transaction already processed");
    }

    // Find token network
    const tokenNetwork = await prisma.tokenNetwork.findFirst({
        where: { fireblocksAssetId: assetId },
    });
    if (!tokenNetwork) {
        return sendError(res, "Unsupported Asset", `No mapping found for assetId ${assetId}`, 400);
    }

    // Find user wallet by destination address
    const userWallet = await prisma.wallet.findFirst({
        where: {
            address: destinationAddress,
            tokenNetworkId: tokenNetwork.id,
        },
        include: {
            userVault: true,
        },
    });
    if (!userWallet) {
        return sendError(res, "Wallet Not Found", `No user wallet found for address ${destinationAddress}`, 404);
    }

    const netAmount = parseFloat(data.amountInfo?.netAmount || amountInfo.amount);
    if (isNaN(netAmount)) {
        return sendError(res, "Invalid Net Amount", "Net amount could not be parsed", 400);
    }

    // Fetch all current sessions
    const sessions = await prisma.userSession.findMany({
        where: { userId: userWallet.userVault.userId },
        orderBy: { lastActive: 'desc' },
    });

    const latestSession = sessions.length > 0 ? sessions[0] : null;
    const currentSession = latestSession ? latestSession.id : null;
    console.log("Current Session ID:", currentSession);

    const userTx = await createTransaction({
        userId: userWallet.userVault.userId,
        vaultId: userWallet.userVault.id,
        tokenNetworkId: tokenNetwork.id,
        type: "DEPOSIT",
        status: "COMPLETED",
        amount: new Decimal(netAmount),
        fireblocksTransactionId,
        txHash: data.txHash || null,
        sourceAddress,
        destinationAddress,
        metadata: { webhookEvent: event },
        sessionId: currentSession,
    });

    await prisma.wallet.update({
        where: { id: userWallet.id },
        data: {
            amount: {
                increment: new Decimal(netAmount),
            },
        },
    });

    const fbTx = await moveAssetsToAdminVault(userTx.id);

    return sendSuccess(res, { userTx, fbTx }, "Deposit recorded and moved to Admin Vault");
}


export async function getcryptoAssets(req, res) {
    try {
        const assets = await getSupportedAssets();

        return sendSuccess(res, assets, "Supported crypto assets fetched successfully");
    } catch (error) {
        logger.error("getcryptoAssets error:", error);
        return sendError(res, error.message || "Internal Server Error", "Failed to fetch crypto assets", 500);
    }
}

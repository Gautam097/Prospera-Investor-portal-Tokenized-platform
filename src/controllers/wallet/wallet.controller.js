import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import qrcode from 'qrcode';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { formatStatus, formatTransactionType } from '../../utils/index.js';
import { createUserWallet, fireblocks, getSupportedAssets, moveAssetsToAdminVault } from '../../services/fireblock/index.js';
import { createTransaction } from '../../models/transaction.model.js';
import { Prisma } from '@prisma/client';
import { getTokenNetworkId } from '../../models/wallet.models.js';

// remove for production
export const seedWalletForUser = async (req, res) => {
    try {
        const { userId } = req.query;

        // Check if wallet exists
        let wallet = await prisma.wallet.findUnique({
            where: { userId },
        });

        if (!wallet) {
            wallet = await prisma.wallet.create({
                data: {
                    userId,
                },
            });
            console.log('Created new wallet for user:', userId);
        } else {
            console.log('Wallet already exists for user:', userId);
        }

        // Supported tokens to seed
        const supportedTokenCodes = ['PROSPERA', 'USDT'];
        const tokens = await prisma.supportedToken.findMany({
            where: {
                code: {
                    in: supportedTokenCodes,
                },
            },
        });

        // Create crypto holdings only if missing
        for (const token of tokens) {
            const existing = await prisma.cryptoHolding.findUnique({
                where: {
                    walletId_tokenId: {
                        walletId: wallet.id,
                        tokenId: token.id,
                    },
                },
            });

            if (!existing) {
                await prisma.cryptoHolding.create({
                    data: {
                        walletId: wallet.id,
                        tokenId: token.id,
                        amount: new Decimal('1000'),
                    },
                });
                console.log(`Seeded crypto ${token.code} for wallet ${wallet.id}`);
            }
        }

        // Supported fiat currencies to seed
        const supportedCurrencyCodes = ['USD', 'INR'];
        const currencies = await prisma.supportedCurrency.findMany({
            where: {
                code: {
                    in: supportedCurrencyCodes,
                },
            },
        });

        // Create fiat holdings only if missing
        for (const currency of currencies) {
            const existing = await prisma.fiatHolding.findUnique({
                where: {
                    walletId_currencyId: {
                        walletId: wallet.id,
                        currencyId: currency.id,
                    },
                },
            });

            if (!existing) {
                await prisma.fiatHolding.create({
                    data: {
                        walletId: wallet.id,
                        currencyId: currency.id,
                        amount: new Decimal('5000'),
                    },
                });
                console.log(`Seeded fiat ${currency.code} for wallet ${wallet.id}`);
            }
        }

        // 4. Seed TokenHoldings if not already present
        const tokenHoldings = await prisma.tokenHoldings.findUnique({
            where: { userId },
        });

        if (!tokenHoldings) {
            await prisma.tokenHoldings.create({
                data: {
                    userId,
                    liquidTokens: new Decimal('1000'), // or 0 if you want to seed empty
                    stakedTokens: new Decimal('0'),
                },
            });
            console.log(`Seeded TokenHoldings for user ${userId}`);
        } else {
            console.log(`TokenHoldings already exists for user ${userId}`);
        }


        return res.status(200).json({ message: 'Wallet seeded', walletId: wallet.id });
    } catch (error) {
        console.error('Error seeding wallet for user:', error);
        return res.status(500).json({ error: 'Failed to seed wallet for user' });
    }
}


/**
 * @swagger
 * /wallet/details:
 *   get:
 *     summary: Get user's wallet details
 *     description: Returns user's fiat and crypto holdings, preferred currency, token balances, and total balance in preferred currency.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wallet details retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     walletId:
 *                       type: string
 *                       example: "abc123-wallet-id"
 *                     preferredCurrency:
 *                       type: string
 *                       example: "USD"
 *                     totalBalance:
 *                       type: string
 *                       example: "10500.75"
 *                     fiatBalance:
 *                       type: string
 *                       example: "5000.50"
 *                     fiatHoldings:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                           amount:
 *                             type: string
 *                           currency:
 *                             type: object
 *                             properties:
 *                               code:
 *                                 type: string
 *                                 example: "USD"
 *                               name:
 *                                 type: string
 *                                 example: "US Dollar"
 *                     cryptoBalance:
 *                       type: string
 *                       example: "5500.25"
 *                     cryptoHoldings:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                           amount:
 *                             type: string
 *                           token:
 *                             type: object
 *                             properties:
 *                               code:
 *                                 type: string
 *                                 example: "BTC"
 *                               name:
 *                                 type: string
 *                                 example: "Bitcoin"
 *                     tokenHoldings:
 *                       type: object
 *                       properties:
 *                         liquid:
 *                           type: number
 *                           example: 1000
 *                         staked:
 *                           type: number
 *                           example: 500
 *                         total:
 *                           type: string
 *                           example: "1500.00"
 *                 message:
 *                   type: string
 *                   example: Wallet details retrieved successfully
 *       401:
 *         description: Unauthorized - userId not found in token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Wallet not found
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
export async function getUserWalletDetails(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

        // Fetch user wallet and preferences
        let user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                preferredCurrency: true,
                wallet: {
                    include: {
                        fiatHoldings: { include: { currency: true } },
                        cryptoHoldings: { include: { token: true } },
                    },
                },
                tokenHoldings: true,
            },
        });

        // ================================
        // Create wallet if not found
        // ================================
        if (!user.wallet) {
            const newWallet = await prisma.wallet.create({
                data: {
                    user: { connect: { id: userId } },
                },
                include: {
                    fiatHoldings: { include: { currency: true } },
                    cryptoHoldings: { include: { token: true } },
                },
            });

            // Update user object with newly created wallet
            user = {
                ...user,
                wallet: newWallet
            };
        }

        const preferredCurrencyCode = user.preferredCurrency?.code || 'USD';

        // ================================
        // Get Fiat Conversion Prices
        // ================================
        const fiatCodes = user.wallet.fiatHoldings.map(h => h.currency.code);
        const uniqueFiatCodes = [...new Set(fiatCodes.filter(c => c !== preferredCurrencyCode))];

        const fiatPrices = await prisma.currencyPrice.findMany({
            where: {
                currency: { code: { in: uniqueFiatCodes } },
                referenceCurrency: { code: preferredCurrencyCode },
            },
            include: {
                currency: true,
                referenceCurrency: true,
            },
        });

        const fiatPriceMap = Object.fromEntries(
            fiatPrices.map(p => [p.currency.code, Number(p.price)])
        );

        // ================================
        // Calculate Fiat Balance
        // ================================
        let totalFiat = 0;
        for (const holding of user.wallet.fiatHoldings) {
            const amount = Number(holding.amount || 0);
            const code = holding.currency.code;

            if (code === preferredCurrencyCode) {
                totalFiat += amount;
            } else {
                const conversionRate = fiatPriceMap[code];
                if (conversionRate) {
                    totalFiat += amount * conversionRate;
                }
            }
        }

        // ================================
        // Get Crypto Conversion Prices
        // ================================
        const cryptoSymbols = user.wallet.cryptoHoldings.map(h => h.token.code);
        const cryptoPrices = await prisma.tokenPrice.findMany({
            where: {
                token: { code: { in: cryptoSymbols } },
                quoteCurrency: { code: preferredCurrencyCode },
            },
            include: {
                token: true,
                quoteCurrency: true,
            },
        });

        const cryptoPriceMap = Object.fromEntries(
            cryptoPrices.map(p => [p.token.code, Number(p.price)])
        );

        // ================================
        // Calculate Crypto Balance
        // ================================
        let totalCrypto = 0;
        for (const holding of user.wallet.cryptoHoldings) {
            const amount = Number(holding.amount || 0);
            const price = cryptoPriceMap[holding.token.code];
            if (price) {
                totalCrypto += amount * price;
            }
        }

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
                token: { code: 'PROSPERA' },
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
            walletId: user.wallet.id,
            preferredCurrency: preferredCurrencyCode,
            totalBalance: (totalFiat + totalCrypto).toFixed(2),
            fiatBalance: totalFiat.toFixed(2),
            fiatHoldings: user.wallet.fiatHoldings,
            cryptoBalance: totalCrypto.toFixed(2),
            cryptoHoldings: user.wallet.cryptoHoldings,
            tokenHoldings: {
                liquid: liquidTokens,
                staked: stakedTokens,
                total: tokenHoldingsValue.toFixed(2),
            },
        });
    } catch (error) {
        logger.error('getUserWalletDetails error:', error);
        return sendError(res, error, 'Error fetching wallet details');
    }
}

/**
 * @swagger
 * /wallet/transactions:
 *   get:
 *     summary: Get user's recent wallet transactions
 *     description: Fetches paginated, filtered wallet transactions for the authenticated user.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: page
 *         in: query
 *         description: Page number for pagination (default=1)
 *         required: false
 *         schema:
 *           type: integer
 *           example: 1
 *       - name: type
 *         in: query
 *         description: Comma-separated transaction types (e.g., BANK_TRANSFER,PURCHASE)
 *         required: false
 *         schema:
 *           type: string
 *           example: "BANK_TRANSFER,PURCHASE"
 *       - name: status
 *         in: query
 *         description: Filter by transaction status (e.g., PENDING, COMPLETED)
 *         required: false
 *         schema:
 *           type: string
 *           example: "COMPLETED"
 *       - name: fromDate
 *         in: query
 *         description: Start date in ISO format (inclusive)
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-08-01"
 *       - name: toDate
 *         in: query
 *         description: End date in ISO format (inclusive)
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-08-05"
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
 *                 data:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     pageSize:
 *                       type: integer
 *                       example: 10
 *                     filters:
 *                       type: object
 *                       properties:
 *                         type:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example: ["BANK_TRANSFER", "PURCHASE"]
 *                         status:
 *                           type: string
 *                           example: "COMPLETED"
 *                         fromDate:
 *                           type: string
 *                           nullable: true
 *                           example: "2025-08-01"
 *                         toDate:
 *                           type: string
 *                           nullable: true
 *                           example: "2025-08-05"
 *                     transactions:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           date:
 *                             type: string
 *                             example: "2025-08-03"
 *                           amount:
 *                             type: string
 *                             example: "$1,000.00"
 *                           action:
 *                             type: string
 *                             example: "Purchase"
 *                           status:
 *                             type: string
 *                             example: "Completed"
 *                 message:
 *                   type: string
 *                   example: Recent wallet transactions fetched
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal Server Error
 */
export async function getUserRecentWalletTransactions(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) {
            return sendError(res, 'User ID missing', 'Unauthorized', 401);
        }

        // Pagination
        const pageSize = 10;
        const page = parseInt(req.query.page) || 1;
        const skip = (page - 1) * pageSize;

        // Filters
        const fromDate = req.query.fromDate ? new Date(req.query.fromDate) : undefined;
        const toDate = req.query.toDate ? new Date(req.query.toDate) : undefined;

        const typeFilter = req.query.type
            ? req.query.type.split(',')
            : [
                'BANK_TRANSFER',
                'PURCHASE',
                'SELL',
                'STAKE',
                'UNSTAKE',
                'FIAT_DEPOSIT',
                'FIAT_WITHDRAW',
                'CRYPTO_SEND',
                'CRYPTO_RECEIVE',
                'EXCHANGE',
            ];

        const statusFilter = req.query.status ? req.query.status.toUpperCase() : undefined;

        // Prisma filter
        const where = {
            userId,
            type: { in: typeFilter },
            ...(statusFilter && { status: statusFilter }),
            ...(fromDate || toDate
                ? {
                    timestamp: {
                        ...(fromDate && { gte: fromDate }),
                        ...(toDate && { lte: toDate }),
                    },
                }
                : {}),
        };

        const transactions = await prisma.transaction.findMany({
            where,
            include: {
                token: true,
                currency: true,
                network: true,
                parentTransaction: true,
                childTransactions: true,
            },
            orderBy: { timestamp: 'desc' },
            skip,
            take: pageSize,
        });

        const formatted = transactions.map(tx => {
            const assetSymbol = tx.currency?.symbol || tx.token?.symbol || '—';
            const assetCode = tx.currency?.code || tx.token?.code || '—';
            const assetName = tx.currency?.name || tx.token?.name || '—';

            const isExchangeParent = tx.type === 'EXCHANGE' && tx.childTransactions.length > 0;
            const isExchangeChild = tx.parentTransactionId !== null;

            return {
                id: tx.id,
                date: tx.timestamp.toISOString().split('T')[0],
                amount: `${assetSymbol}${Number(tx.amount).toLocaleString(undefined, { maximumFractionDigits: 8 })}`,
                asset: {
                    symbol: assetSymbol,
                    code: assetCode,
                    name: assetName,
                    isCustomToken: tx.isCustomToken,
                },
                network: tx.network ? {
                    name: tx.network.name,
                    code: tx.network.code,
                } : null,
                action: formatTransactionType(tx.type),
                status: formatStatus(tx.status),
                fee: tx.fee ? Number(tx.fee).toFixed(8) : null,
                initiatedBy: tx.initiatedBy || 'User',
                description: tx.description || null,
                isExchangeParent,
                isExchangeChild,
                parentTransactionId: tx.parentTransactionId,
            };
        });

        return sendSuccess(res, {
            page,
            pageSize,
            filters: {
                type: typeFilter,
                status: statusFilter ?? 'ALL',
                fromDate: fromDate?.toISOString() ?? null,
                toDate: toDate?.toISOString() ?? null,
            },
            transactions: formatted,
        });
    } catch (err) {
        return sendError(res, err, 'Error fetching wallet transactions');
    }
}

export async function addWalletMoneyBankTransfer(req, res) {
    try {
        const userId = req.user?.userId;
        const {
            currencyCode,
            amount,
            bankName,
            accountNumber,
            swiftCode,
            beneficiaryName,
            beneficiaryAddress,
            isNostro,
            correspondentBankName,
            nostroAccountNumber,
            nostroSwiftCode,
            nostroBankAccount,
            nostroBankCountry,
            swiftFee
        } = req.body;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Missing user ID', 401);
        }

        if (!currencyCode || !amount || isNaN(amount) || Number(amount) <= 0) {
            return sendError(res, 'Invalid input', 'Invalid currency or amount', 400);
        }

        const currency = await prisma.supportedCurrency.findUnique({
            where: { code: currencyCode.toUpperCase() },
        });

        if (!currency) {
            return sendError(res, 'Unsupported currency', 'Currency not found', 400);
        }

        let wallet = await prisma.wallet.findUnique({ where: { userId } });

        if (!wallet) {
            wallet = await prisma.wallet.create({ data: { userId } });
        }

        const tx = await prisma.transaction.create({
            data: {
                userId,
                walletId: wallet.id,
                type: 'BANK_TRANSFER',
                status: 'PENDING',
                amount: Number(amount),
                currencySymbol: currency.code,

                bankName,
                accountNumber,
                swiftCode,
                beneficiaryName,
                beneficiaryAddress,
                isNostro: isNostro || false,
                correspondentBankName,
                nostroAccountNumber,
                nostroSwiftCode,
                nostroBankAccount,
                nostroBankCountry,
                swiftFee: swiftFee ? Number(swiftFee) : null,
            },
        });

        return sendSuccess(res, tx, 'Bank transfer initiated. Awaiting confirmation.');
    } catch (error) {
        logger.error('addWalletMoneyBankTransfer error:', error);
        return sendError(
            res,
            error.message || 'Internal Server Error',
            'Failed to initiate bank transfer',
            500
        );
    }
}

export async function confirmBankTransfer(req, res) {
    try {
        const { transactionId } = req.body;

        const tx = await prisma.transaction.findUnique({ where: { id: transactionId } });

        if (!tx || tx.status !== 'PENDING' || tx.type !== 'BANK_TRANSFER') {
            return sendError(res, 'Invalid transaction', 'Transaction not found or already processed', 400);
        }

        const currency = await prisma.supportedCurrency.findFirst({
            where: { code: tx.currencySymbol },
        });

        if (!currency) {
            return sendError(res, 'Currency error', 'Currency not found', 400);
        }

        const holding = await prisma.fiatHolding.findUnique({
            where: {
                walletId_currencyId: {
                    walletId: tx.walletId,
                    currencyId: currency.id,
                },
            },
        });

        if (holding) {
            await prisma.fiatHolding.update({
                where: {
                    walletId_currencyId: {
                        walletId: tx.walletId,
                        currencyId: currency.id,
                    },
                },
                data: {
                    amount: {
                        increment: tx.amount,
                    },
                },
            });
        } else {
            await prisma.fiatHolding.create({
                data: {
                    walletId: tx.walletId,
                    currencyId: currency.id,
                    amount: tx.amount,
                },
            });
        }

        await prisma.transaction.update({
            where: { id: transactionId },
            data: { status: 'COMPLETED' },
        });

        return sendSuccess(res, null, 'Bank transfer confirmed and wallet updated');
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
 *     summary: Get supported tokens and their active networks
 *     description: Retrieves a list of supported tokens along with their associated active networks.
 *     tags:
 *       - wallet
 *     responses:
 *       200:
 *         description: List of supported tokens and networks fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tokens:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       code:
 *                         type: string
 *                         example: "USDC"
 *                       name:
 *                         type: string
 *                         example: "USD Coin"
 *                       symbol:
 *                         type: string
 *                         example: "USDC"
 *                       logoUrl:
 *                         type: string
 *                         format: uri
 *                         example: "https://cdn.example.com/usdc.png"
 *                       networks:
 *                         type: array
 *                         items:
 *                           type: object
 *                           properties:
 *                             code:
 *                               type: string
 *                               example: "ETH"
 *                             name:
 *                               type: string
 *                               example: "Ethereum"
 *                             fireblocksAssetSuffix:
 *                               type: string
 *                               example: "ETH"
 *                             logoUrl:
 *                               type: string
 *                               format: uri
 *                               example: "https://cdn.example.com/eth.png"
 *       500:
 *         description: Internal server error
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

        const result = tokens.map(token => ({
            id: token.id,
            code: token.code,
            name: token.name,
            symbol: token.symbol,
            logoUrl: token.logoUrl,
            networks: token.tokenNetworks
                // .filter(tn => tn.network?.isActive)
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
 *   get:
 *     summary: Get receiving deposit address for a token on a specific network
 *     description: Retrieves (or generates) a deposit address for a given token and network for the authenticated user. Returns a QR code as base64.
 *     tags:
 *       - wallet
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: tokenCode
 *         schema:
 *           type: string
 *         required: true
 *         description: The code of the token (e.g., USDC)
 *         example: "USDC"
 *       - in: query
 *         name: networkCode
 *         schema:
 *           type: string
 *         required: true
 *         description: The code of the network (e.g., ETH)
 *         example: "ETH"
 *     responses:
 *       200:
 *         description: Deposit address retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 fromCache:
 *                   type: boolean
 *                   example: true
 *                 address:
 *                   type: string
 *                   example: "0x1234abcd5678ef..."
 *                 tag:
 *                   type: string
 *                   nullable: true
 *                   example: null
 *                 assetId:
 *                   type: string
 *                   example: "USDC_ETH"
 *                 qrCode:
 *                   type: string
 *                   format: byte
 *                   description: Base64 encoded QR code of the deposit address
 *       400:
 *         description: Missing or invalid fields
 *       401:
 *         description: Unauthorized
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

        let tokenNetworkId;
        try {
            tokenNetworkId = await getTokenNetworkId(tokenId, networkId);
        } catch (err) {
            logger.error("getTokenNetworkId failed:", err);
            return sendError(res, "Database Error", "Failed to fetch token-network mapping", 500);
        }

        if (!tokenNetworkId) {
            return sendError(res, "Not Found", "Token or network not supported", 404);
        }

        let wallet;
        try {
            wallet = await createUserWallet(userId, tokenNetworkId);
        } catch (err) {
            logger.error("createUserWallet failed:", err);
            return sendError(res, "Internal Server Error", "Could not create wallet", 500);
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
        return sendError(res, "Internal Server Error", "Unexpected error occurred", 500);
    }
}

export async function fireblocksWebhook(req, res) {
    try {
        const event = req.body;

        if (!event || !event.data) {
            return sendError(res, "Bad Request", "Invalid payload", 400);
        }

        const { type, data } = event;

        // Only handle completed transaction status updates of type RECEIVE
        if (
            type !== "TRANSACTION_STATUS_UPDATED" ||
            data.status !== "COMPLETED"
        ) {
            return sendSuccess(res, null, "Event ignored");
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

        const [tokenCode, networkCode] = assetId.split("_");

        if (!tokenCode || !networkCode) {
            return sendError(res, "Invalid Asset ID", "Could not extract token or network code", 400);
        }

        // Step 1: Check for duplicate transaction
        const existingTx = await prisma.transaction.findFirst({
            where: {
                transactionInfo: {
                    path: ['fireblocksTransactionId'],
                    equals: fireblocksTransactionId
                }
            }
        });

        if (existingTx) {
            return sendSuccess(res, null, "Transaction already processed");
        }

        // Step 2: Get Token & Network
        const token = await prisma.supportedToken.findFirst({
            where: {
                code: tokenCode,
                supportedNetworks: {
                    some: { code: networkCode }
                }
            },
            include: {
                supportedNetworks: {
                    where: { code: networkCode }
                }
            }
        });

        if (!token || token.supportedNetworks.length === 0) {
            return sendError(res, "Not Found", "Token or network not supported", 404);
        }

        const network = token.supportedNetworks[0];

        // Step 3: Find the deposit address to identify the user
        const depositAddress = await prisma.depositAddress.findFirst({
            where: {
                address: destinationAddress,
                tokenId: token.id,
                networkId: network.id
            }
        });

        if (!depositAddress) {
            logger.warn("Address not linked to any user:", destinationAddress);
            return sendError(res, "Not Found", "No deposit address found for this address", 404);
        }

        const wallet = await prisma.wallet.findUnique({
            where: {
                userId: depositAddress.userId
            },
        });

        if (!wallet) {
            logger.warn("Wallet not found for userId:", depositAddress.user.id);
            return sendError(res, "Not Found", "Wallet not found for this user", 404);
        }

        // Step 4: Find the matching cryptoHolding using walletId, tokenId, networkId
        await prisma.cryptoHolding.upsert({
            where: {
                walletId_tokenId: {
                    walletId: wallet.id,
                    tokenId: token.id
                }
            },
            update: {
                amount: {
                    increment: new Prisma.Decimal(amount)
                }
            },
            create: {
                walletId: wallet.id,
                tokenId: token.id,
                amount: new Prisma.Decimal(amount)
            }
        });

        // Step 6: Create a transaction log entry
        const transaction = await createTransaction({
            userId: wallet.userId,
            walletId: wallet.id,
            type: 'CRYPTO_RECEIVE',
            amount: new Prisma.Decimal(amount),
            tokenId: token.id,
            currencyId: null,
            isCustomToken: token.isCustomToken ?? false,
            networkId: network.id,
            description: `Deposit via Fireblocks`,
            fee: null,
            initiatedBy: 'SYSTEM',
            status: 'COMPLETED',
            transactionInfo: {
                fireblocksTransactionId,
                assetId,
                sourceAddress: sourceAddress || null,
                destinationAddress,
                raw: data,
            },
        });

        return sendSuccess(res, {
            userId: wallet.userId,
            walletId: wallet.id,
            tokenCode,
            networkCode,
            amount,
            assetId,
            fireblocksTransactionId,
            transactionId: transaction.id
        }, "Deposit credited successfully");
    } catch (error) {
        logger.error("fireblocksWebhook error:", error);
        return sendError(res, "Internal Server Error", "Failed to process webhook", 500);
    }
}

export async function getcryptoAssets(req, res) {
    try {
        const assets = await getSupportedAssets();

        return sendSuccess(res, assets, "Supported crypto assets fetched successfully");
    } catch (error) {
        logger.error("getcryptoAssets error:", error);
        return sendError(res, "Internal Server Error", "Failed to fetch crypto assets", 500);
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

        console.log(destinationAddress, tokenNetwork.id);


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
        console.log('sdfghjkjhgfd');

        if (!userWallet) {
            return sendError(
                res,
                "Wallet Not Found",
                `No user wallet found for address ${destinationAddress}`,
                404
            );
        }

        // Step 4: Record user transaction
        const userTx = await createTransaction({
            userId: userWallet.userVault.userId,
            vaultId: userWallet.userVault.id,
            tokenNetworkId: tokenNetwork.id,
            type: "DEPOSIT",
            status: "COMPLETED",
            amount: new Decimal(amount),
            fireblocksTransactionId,
            sourceAddress,
            destinationAddress,
            metadata: { webhookEvent: event },
        });

        // Step 5: Move assets into Admin Vault
        const fbTx = await moveAssetsToAdminVault(userTx.id);

        return sendSuccess(res, { userTx, fbTx }, "Transaction recorded and moved to Admin Vault");

    } catch (error) {
        logger.error("fireblockCryptoWebhook error:", error);
        return sendError(res, "Internal Server Error", "Failed to process webhook", 500);

    }
}
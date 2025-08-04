import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import qrcode from 'qrcode';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { formatStatus, formatTransactionType } from '../../utils/index.js';
import { fireblocks, getReceivingAddressFromVault, getVaultAccountIdForUser } from '../../services/fireblock/index.js';

export const seedWalletForUser = async (req, res) => {
    try {
        const { userId } = req.user;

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

        return res.status(200).json({ message: 'Wallet seeded', walletId: wallet.id });
    } catch (error) {
        console.error('Error seeding wallet for user:', error);
        return res.status(500).json({ error: 'Failed to seed wallet for user' });
    }
}


export async function getUserWalletDetails(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

        // Fetch user wallet and preferences
        const user = await prisma.user.findUnique({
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

        if (!user?.wallet) return sendError(res, 'Wallet not found', 'Wallet not found', 404);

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
                total: totalTokens.toFixed(2),
            },
        });
    } catch (error) {
        logger.error('getUser error:', error);
        return sendError(res, error, 'Error fetching wallet details');
    }
}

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
            : ['BANK_TRANSFER', 'PURCHASE', 'SELL', 'FIAT_DEPOSIT', 'FIAT_WITHDRAW', 'CRYPTO_SEND', 'CRYPTO_RECEIVE'];
        const statusFilter = req.query.status ? req.query.status.toUpperCase() : undefined;

        // Build Prisma filter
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
            orderBy: { timestamp: 'desc' },
            skip,
            take: pageSize,
        });

        const formatted = transactions.map(tx => ({
            date: tx.timestamp.toISOString().split('T')[0],
            amount: `${tx.currencySymbol ?? ''}${Number(tx.amount).toLocaleString()}`,
            action: formatTransactionType(tx.type),
            status: formatStatus(tx.status),
        }));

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
export async function getSupportedAssetsAndNetworks(req, res) {
    try {
        const tokens = await prisma.supportedToken.findMany({
            where: { isActive: true },
            include: {
                supportedNetworks: {
                    where: { isActive: true },
                },
            },
        });

        const result = tokens.map(token => ({
            code: token.code,
            name: token.name,
            symbol: token.symbol,
            logoUrl: token.logoUrl,
            networks: token.supportedNetworks.map(network => ({
                code: network.code,
                name: network.name,
                fireblocksAssetSuffix: network.fireblocksAssetSuffix,
                logoUrl: network.logoUrl,
            })),
        }));

        return res.status(200).json({ tokens: result });
    } catch (error) {
        console.error('Error fetching supported tokens:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getReceivingAddress(req, res) {
    const { tokenCode, networkCode } = req.query;
    const { userId } = req.user;

    if (!userId || !tokenCode || !networkCode) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // Step 1: Get token and network
        const token = await prisma.supportedToken.findUnique({
            where: { code: tokenCode },
            include: {
                supportedNetworks: {
                    where: { code: networkCode },
                },
            },
        });

        if (!token || token.supportedNetworks.length === 0) {
            return res.status(400).json({ error: 'Invalid token or network' });
        }

        const network = token.supportedNetworks[0];

        // Step 2: Dynamically find Fireblocks Asset ID
        const supportedAssets = await fireblocks.getSupportedAssets();
        const matchedAsset = supportedAssets.find(
            (asset) =>
                asset.id.startsWith(tokenCode) &&
                asset.id.includes(network.fireblocksAssetSuffix)
        );

        if (!matchedAsset) {
            return res.status(400).json({ error: 'Asset not supported on this network in Fireblocks' });
        }

        const assetId = matchedAsset.id;

        // Step 3: Check if address already exists for this user/token/network
        const existing = await prisma.depositAddress.findUnique({
            where: {
                userId_tokenId_networkId: {
                    userId,
                    tokenId: token.id,
                    networkId: network.id,
                },
            },
        });

        if (existing) {
            const scanner = await qrcode.toDataURL(existing.address);

            return res.status(200).json({
                fromCache: true,
                address: existing.address,
                tag: existing.tag,
                assetId,
                qrCode: scanner, // base64 QR code
            });
        }

        // Step 4: Fetch address from Fireblocks
        const vaultAccountId = '1';
        const addresses = await fireblocks.getDepositAddresses(vaultAccountId, assetId);

        if (!addresses || addresses.length === 0) {
            return res.status(500).json({ error: 'No address returned from Fireblocks' });
        }

        const addr = addresses[0];

        // Step 5: Save to DB
        const saved = await prisma.depositAddress.create({
            data: {
                userId,
                tokenId: token.id,
                networkId: network.id,
                assetId,
                address: addr.address,
                tag: addr.tag || null,
            },
        });

        const scanner = await qrcode.toDataURL(saved.address);

        return res.status(200).json({
            fromCache: false,
            address: saved.address,
            tag: saved.tag,
            assetId,
            qrCode: scanner,
        });
    } catch (error) {
        console.error('getDepositAddress error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function fireblocksWebhook(req, res) {
    try {
        const event = req.body;

        if (!event || !event.data) {
            return res.status(400).json({ message: "Invalid payload" });
        }

        const { type, data } = event;

        // Only care about final status update events
        if (type !== "TRANSACTION_STATUS_UPDATED" || data.status !== "COMPLETED") {
            return res.status(200).json({ message: "Ignored event" });
        }

        const {
            assetId,
            destinationAddress,
            amountInfo,
            id: fireblocksTransactionId
        } = data;

        const tokenCode = assetId.split("_")[0]; // USDC from USDC_ETH_TEST5_AN74
        const networkCode = assetId.split("_")[1]; // ETH

        // Match user by address
        const cryptoHolding = await prisma.cryptoHolding.findFirst({
            where: {
                receivingAddress: destinationAddress,
                token: {
                    code: tokenCode,
                    networks: {
                        some: { code: networkCode }
                    }
                }
            },
            include: {
                wallet: true
            }
        });

        if (!cryptoHolding) {
            console.warn("Address not linked to any user:", destinationAddress);
            return res.status(404).json({ message: "User wallet not found for this address" });
        }

        const amount = parseFloat(amountInfo?.amount);

        // Update user’s wallet balance
        await prisma.cryptoHolding.update({
            where: { id: cryptoHolding.id },
            data: {
                amount: {
                    increment: amount
                }
            }
        });

        // Create transaction log
        await prisma.transaction.create({
            data: {
                userId: cryptoHolding.wallet.userId,
                walletId: cryptoHolding.walletId,
                tokenId: cryptoHolding.tokenId,
                type: 'DEPOSIT',
                amount,
                currencySymbol: tokenCode,
                network: assetId,
                fireblocksTransactionId,
                status: 'COMPLETED'
            }
        });

        return res.status(200).json({ message: "Deposit credited" });
    } catch (error) {
        console.error("Webhook error:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}

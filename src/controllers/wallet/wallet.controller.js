import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';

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
        if (!userId) return res.status(401).json({ message: 'Unauthorized' });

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

        if (!user?.wallet) return res.status(404).json({ message: 'Wallet not found' });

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

        console.log(fiatPrices);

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
        return res.status(200).json({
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
        console.error('Error fetching wallet details:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
}

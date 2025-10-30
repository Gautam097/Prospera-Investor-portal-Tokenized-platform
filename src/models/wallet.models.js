import { Decimal } from '@prisma/client/runtime/library';
import env from '../config/env.js';
import prisma from '../lib/prisma.js';
import logger from '../utils/winston.logger.js';
import { createUserWallet } from '../services/fireblock/index.js';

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

export async function getTokenNetwork(tokenId, networkId) {
    try {
        if (!tokenId || !networkId) {
            throw new Error('Token ID and Network ID are required');
        }

        const tokenNetwork = await prisma.tokenNetwork.findFirst({
            where: {
                tokenId,
                networkId,
            },
        });

        if (!tokenNetwork) {
            throw new Error('Invalid token or network');
        }

        return tokenNetwork;
    } catch (error) {
        console.error('Invalid token or network:', error);
        throw new Error('Invalid token or network');
    }
}

export async function getProsperaTokenprice(preferredCurrencyCode = 'USD') {
    try {
        const tokenPrice = await prisma.tokenPrice.findFirst({
            where: {
                token: { code: "PUSD" },
                quoteCurrency: { code: preferredCurrencyCode },
            },
            orderBy: {
                timestamp: 'desc',
            },
            include: {
                token: true,
                quoteCurrency: true,
            },
        });

        if (!tokenPrice) {
            throw new Error(`Token price for ${tokenCode} not found`);
        }

        return tokenPrice;
    } catch (error) {
        console.error('Error fetching Prospera token price:', error);
        throw new Error('Failed to fetch Prospera token price');
    }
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

export async function getUserWallet(userId, tokenNetworkId) {
    try {
        // Fetch the user's vault
        const userVault = await prisma.userVault.findFirst({
            where: {
                userId,
            },
        });
        if (!userVault) {
            return null;
        }

        // Try to find an existing wallet
        let wallet = await prisma.wallet.findUnique({
            where: {
                userVaultId_tokenNetworkId: {
                    userVaultId: userVault.id,
                    tokenNetworkId,
                },
            },
            include: {
                tokenNetwork: true,
            },
        });

        // If wallet doesn't exist, create it
        if (!wallet) {
            wallet = await createUserWallet(userId, tokenNetworkId);

            // Optionally re-fetch the wallet with relations
            wallet = await prisma.wallet.findUnique({
                where: {
                    userVaultId_tokenNetworkId: {
                        userVaultId: userVault.id,
                        tokenNetworkId,
                    },
                },
                include: {
                    tokenNetwork: true,
                },
            });
        }

        return wallet;
    } catch (error) {
        console.error('Error fetching user wallet:', error);
        throw new Error('Failed to fetch user wallet');
    }
}

export async function getExchangeRate(currencyId, referenceCurrencyId) {
    try {
        let defaultCurrency;
        if (!referenceCurrencyId) {
            defaultCurrency = await prisma.supportedCurrency.findFirst({
                where: { code: 'USD', isActive: true },
            });

            if (!defaultCurrency) {
                throw new Error('Default currency USD not found.');
            }
            referenceCurrencyId = defaultCurrency.id;
        }
        if (currencyId === referenceCurrencyId) {
            console.log('No conversion needed');
            return 1; // No conversion needed
        }

        const exchangeRate = await prisma.currencyPrice.findFirst({
            where: {
                currencyId,
                referenceCurrencyId,
            },
            orderBy: {
                timestamp: 'desc',
            },
        });

        if (!exchangeRate) {
            throw new Error(`Exchange rate for ${currencyCode} to ${preferredCurrencyCode} not found`);
        }

        return exchangeRate.price;
    } catch (error) {
        console.error('Error fetching exchange rate:', error);
        throw new Error('Failed to fetch exchange rate');
    }
}

export async function getCryptoExchangeRate(tokenId, referenceCurrencyId) {
    try {
        let defaultCurrency;
        if (!referenceCurrencyId) {
            defaultCurrency = await prisma.supportedCurrency.findFirst({
                where: { code: 'USD', isActive: true },
            });

            if (!defaultCurrency) {
                throw new Error('Default currency USD not found.');
            }
            referenceCurrencyId = defaultCurrency.id;
        }

        const exchangeRate = await prisma.tokenPrice.findFirst({
            where: {
                tokenId,
                quoteCurrencyId: referenceCurrencyId,
            },
            orderBy: {
                timestamp: 'desc',
            },
        });

        if (!exchangeRate) {
            return 0;
            throw new Error(`Exchange rate for ${tokenId} to ${defaultCurrency?.code} not found`);
        }

        return exchangeRate.price;
    } catch (error) {
        console.error('Error fetching exchange rate:', error);
        throw new Error('Failed to fetch exchange rate');
    }
}

export async function getProsperaToken() {
    try {
        // fetch token
        const token = await prisma.supportedToken.findUnique({
            where: { code: env.PROSPERA_TOKEN_CODE }
        });

        if (!token) {
            throw new Error("PUSD token not found");
        }

        // fetch network
        const network = await prisma.supportedNetwork.findUnique({
            where: { code: env.PROSPERA_NETWORK_CODE }
        });

        if (!network) {
            throw new Error("PUSD network not found");
        }

        return { token, network };
    } catch (error) {
        logger.error("Error fetching PUSD TokenNetworkId:", error);
        throw error;
    }
}

export async function convertToken({ fromTokenId, amount, toTokenId }) {
    if (!fromTokenId || !toTokenId || !amount || isNaN(amount) || parseFloat(amount) <= 0) {
        throw new Error("Invalid conversion parameters");
    }

    // 1. Get token prices
    const fromTokenPrice = await getCryptoExchangeRate(fromTokenId);

    const toTokenPrice = await getCryptoExchangeRate(toTokenId);

    if (!fromTokenPrice || isNaN(fromTokenPrice || fromTokenPrice <= 0)) throw new Error("Invalid source token price");
    if (!toTokenPrice || isNaN(toTokenPrice) || toTokenPrice <= 0) throw new Error("Invalid target token price");

    // 2. Convert
    const usdValue = new Decimal(amount).mul(new Decimal(fromTokenPrice));
    const convertedAmount = usdValue.div(new Decimal(toTokenPrice));

    if (convertedAmount.lte(0) || !convertedAmount.isFinite()) {
        throw new Error("Conversion calculation failed");
    }

    return { convertedAmount: convertedAmount, fromUsdValue: usdValue };
}

export async function updateUserPusdWalletBalance(userId, amount, operation) {
    try {
        if(!userId || !amount || isNaN(amount) || parseFloat(amount) <= 0 || !['ADD', 'SUBTRACT'].includes(operation)) {
            throw new Error("Invalid parameters for updating PUSD wallet balance");
        }

        const { token, network } = await getProsperaToken();
        const tokenNetwork = await getTokenNetwork(token.id, network.id);
        const userWallet = await getUserWallet(userId, tokenNetwork.id);

        if (!userWallet) {
            throw new Error("User PUSD wallet not found");
        }

        return await prisma.$transaction(async (tx) => {
            let newBalance;

            if (operation === 'ADD') {
                newBalance = new Decimal(userWallet.amount).add(new Decimal(amount));
            } else if (operation === 'SUBTRACT') {
                newBalance = new Decimal(userWallet.amount).sub(new Decimal(amount));
                if (newBalance.lt(0)) {
                    throw new Error("Insufficient balance in PUSD wallet");
                }
            } else {
                throw new Error("Invalid operation type");
            }

            // Update wallet balance
            const updatedWallet = await tx.wallet.update({
                where: { id: userWallet.id },
                data: { amount: newBalance.toFixed() },
            });

            // Update tokenHoldings
            if (operation === 'ADD') {
                await tx.tokenHoldings.upsert({
                    where: { userId },
                    create: {
                        userId,
                        liquidTokens: amount,
                    },
                    update: {
                        liquidTokens: { increment: amount },
                    },
                });
            } else if (operation === 'SUBTRACT') {
                await tx.tokenHoldings.update({
                    where: { userId },
                    data: {
                        liquidTokens: { decrement: amount },
                    },
                });
            }

            return updatedWallet;
        });
    } catch (error) {
        console.error('Error updating user PUSD wallet balance:', error);
        throw new Error('Failed to update user PUSD wallet balance');
    }
}

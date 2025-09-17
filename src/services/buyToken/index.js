import prisma from "../../lib/prisma.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { Decimal } from '@prisma/client/runtime/library';
import { createTransaction } from "../../models/transaction.model.js";
import logger from '../../utils/winston.logger.js';
import axios from 'axios';

export async function tokenPurchaseHandler(res, tokenPurchase, event) {
    try {
        const { data } = event;
        const netAmount = parseFloat(data.amountInfo?.netAmount || data.amountInfo?.amount);
        if (isNaN(netAmount)) {
            return sendError(res, "Invalid Net Amount", "Net amount could not be parsed", 400);
        }

        const fireblocksTransactionId = data.id;
        const txHash = data.txHash || null;
        const sourceAddress = data.sourceAddress;
        const destinationAddress = data.destinationAddress;

        return await prisma.$transaction(async (tx) => {

            //  Check for duplicate transaction
            const existingTx = await tx.cryptoTransaction.findFirst({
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

            //  Create the transaction
            const cryptoTx = await tx.cryptoTransaction.create({
                data: {
                    userId: tokenPurchase.userId,
                    vaultId: tokenPurchase.user.vault.id,
                    tokenNetworkId: tokenPurchase.tokenNetworkId,
                    type: "PURCHASE",
                    status: "COMPLETED",
                    amount: new Decimal(netAmount),
                    fireblocksTransactionId,
                    txHash,
                    sourceAddress,
                    destinationAddress,
                    metadata: { webhookEvent: event },
                },
            });

            //  Update token purchase to SUCCESS and link the transaction
            const updatedPurchase = await tx.tokenPurchase.update({
                where: { id: tokenPurchase.id },
                data: {
                    status: "COMPLETED",
                    cryptoTransactionId: cryptoTx.id,
                },
            });

            //  Update user's wallet balance
            await tx.wallet.update({
                where: {
                    userVaultId_tokenNetworkId: {
                        userVaultId: tokenPurchase.user.vault.id,
                        tokenNetworkId: tokenPurchase.tokenNetworkId,
                    }
                },
                data: {
                    amount: {
                        increment: new Decimal(netAmount),
                    },
                },
            });

            return sendSuccess(res, { cryptoTx, updatedPurchase }, "Token purchase completed successfully");
        });

    } catch (error) {
        logger.error("tokenPurchaseHandler error:", error);
        return sendError(res, "Internal Server Error", "Failed to process token purchase", 500);
    }
}

export async function convertToUsd(tokenSymbol, amount) {
    try {
        const symbol = tokenSymbol.toLowerCase();
        const { data } = await axios.get(process.env.COINGECKO_URL, {
            params: {
                ids: symbol,
                vs_currencies: "usd",
            },
        });

        const priceUsd = data[symbol]?.usd;
        if (priceUsd == null) {
            throw new Error(`Price not found for ${symbol}`);
        }

        const usdValue = parseFloat(amount) * priceUsd;
        return usdValue;

    } catch (error) {
        console.error("Conversion error:", error.message);
        throw new Error("Failed to convert token to USD");
    }
}

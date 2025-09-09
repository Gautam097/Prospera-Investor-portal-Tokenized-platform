import prisma from "../../lib/prisma.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { Decimal } from '@prisma/client/runtime/library';
import { createTransaction } from "../../models/transaction.model.js";
import logger from '../../utils/winston.logger.js';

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
                    status: "SUCCESS",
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

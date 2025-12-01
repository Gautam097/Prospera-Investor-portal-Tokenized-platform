import prisma from "../../lib/prisma.js";
import { createTransaction } from "../../models/transaction.model.js";
import { getUserWallet } from "../../models/wallet.models.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { emitWalletNotification } from "../../websocket/websocketEmitter.js";

export async function withdrawalRequestHandler(res, withdrawalRequest, event) {
    try {
        console.log("Processing withdrawal request webhook:", event);

        if (event.data.status !== "COMPLETED") {
            console.log("Withdrawal not completed, ignoring event.");            
            return sendSuccess(res, null, "Event ignored");
        }

        const { id, userId, amount, tokenNetworkId } = withdrawalRequest;

        const userwallet = await getUserWallet(userId, tokenNetworkId);
        if (!userwallet) {
            return sendError(res, "User wallet not found", "Bad Request", 400);
        }

        if (userwallet.balance < amount) {
            return sendError(res, "Insufficient wallet balance", "Bad Request", 400);
        }

        // 1. Deduct amount from user's wallet
        await prisma.wallet.update({
            where: { id: userwallet.id },
            data: {
                amount: {
                    decrement: amount,
                },
            },
        });
        // 2. Mark withdrawal request as COMPLETED
        await prisma.cryptoWithdrawalRequest.update({
            where: { id },
            data: {
                status: "COMPLETED",
            },
        });

        await prisma.cryptoTransaction.update({
            where: {
                id: withdrawalRequest.transactionId,
            },
            data: {
                type: "WITHDRAWAL",
                status: "COMPLETED",
                sourceAddress: event.data.sourceAddress,
                destinationAddress: event.data.destinationAddress,
                fee: event.data.feeInfo.networkFee,
                txHash: event.data.txHash,
                metadata: { webhookEvent: event },
            }
        });

        emitWalletNotification(userId, 'CRYPTO_WITHDRAW_COMPLETED');

        return sendSuccess(res, null, "Withdrawal processed successfully");
    } catch (error) {
        console.error("Error in withdrawalRequestHandler:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while processing withdrawal",
        });
    }

}
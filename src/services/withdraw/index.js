import prisma from "../../lib/prisma.js";
import { createTransaction } from "../../models/transaction.model.js";
import { getUserWallet } from "../../models/wallet.models.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";

export async function withdrawalRequestHandler(res, withdrawalRequest, event) {
    try {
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
        const sessions = await prisma.userSession.findMany({
            where: { userId: userId },
            orderBy: { lastActive: 'desc' },
        });

        const latestSesion = sessions.length > 0 ? sessions[0] : null;
        const currentSession = latestSesion ? latestSesion.id : null;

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
                sessionId: currentSession,
            }
        });

        return sendSuccess(res, null, "Withdrawal processed successfully");
    } catch (error) {
        console.error("Error in withdrawalRequestHandler:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while processing withdrawal",
        });
    }

}
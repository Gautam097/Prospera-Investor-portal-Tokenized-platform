import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import speakeasy from 'speakeasy';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { generateOTP, sendOTPByEmail } from '../../utils/otp.js';
import { Prisma } from '@prisma/client';
import { createTransaction } from '../../models/transaction.model.js';
import { getPusdTokenNetworkId } from '../../models/wallet.models.js';

export async function initiateProsperaTransfer(req, res) {
    try {
        const { userId } = req.user;
        const { transferAmount, prosperaId } = req.body;

        if (!transferAmount || !prosperaId) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        const tokenNetworkId = await getPusdTokenNetworkId();

        const amountDecimal = new Prisma.Decimal(transferAmount);

        // fetch sender user for email/phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const result = await prisma.$transaction(async (tx) => {
            const recipientAcc = await tx.user.findUnique({
                where: { prosperaId },
                select: { id: true },
            });

            if (!recipientAcc) {
                throw new Error("Recipient account not found");
            }

            const sender = await tx.tokenHoldings.findUnique({
                where: { userId: userId },
                select: { liquidTokens: true },
            });

            if (!sender) {
                throw new Error("Sender token account not found");
            }

            if (sender.liquidTokens.lt(amountDecimal)) {
                throw new Error("Insufficient balance");
            }

            // create withdrawal request for recipient
            const withdrawalRequest= await tx.cryptoWithdrawalRequest.create({
                data: {
                    userId,
                    amount: amountDecimal,
                    tokenNetworkId,
                    destination: prosperaId,
                },
            });

            return { success: true, transferred: amountDecimal.toString(), withdrawalRequest };
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'CRYPTO_WITHDRAWAL');
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'CRYPTO_WITHDRAWAL',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'CRYPTO_WITHDRAWAL',
            },
        });

        return sendSuccess(res, result, "Transfer Request Created. Awaiting Verification.");
    } catch (error) {
        logger.error("Error in initiateWithdrawal:", error);
        return sendError(res, "Internal Server Error", "Server Error", 500);
    }
}

export async function verifyWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, otp } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !otp) {
            return sendError(res, "Missing fields", "withdrawalRequestId and otp are required", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Not Found", "Withdrawal request not found", 404);
        }

        if (withdrawalRequest.emailVerified) {
            return sendError(res, "Already Verified", "Email OTP already verified", 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, phoneNumber: true },
        });

        // Verify OTP
        const record = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'CRYPTO_WITHDRAWAL',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!record) {
            return sendError(res, 'OTP not found", "No OTP found for withdrawal', 401);
        }

        if (new Date(record.expiresAt) < new Date()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, 'OTP expired', 'Unauthorized', 401);
        }

        if (record.code !== otp) {
            return sendError(res, "Invalid OTP", "The provided OTP is incorrect", 400);
        }

        // Mark emailVerified = true
        await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: { emailVerified: true },
        });

        // Consume OTP (delete after success)
        await prisma.userOtp.delete({ where: { id: record.id } });


        return sendSuccess(res, { withdrawalRequestId }, "Email OTP verified successfully");
    } catch (error) {
        console.error(error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

export async function resendWithdrawalEmailOtp(req, res) {
    try {

    } catch (error) {
        logger.error("Error in resendWithdrawalEmailOtp:", error);
        return sendError(res, "Internal Server Error", "Server Error", 500);
    }
}

export async function verifyWithdrawalMfa(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, mfaCode } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !mfaCode) {
            return sendError(res, "Missing fields", "withdrawalRequestId and mfaCode are required", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Not Found", "Withdrawal request not found", 404);
        }

        if (!withdrawalRequest.emailVerified) {
            return sendError(res, "Forbidden", "Email OTP must be verified first", 403);
        }

        if (withdrawalRequest.mfaVerified) {
            return sendError(res, "Already Verified", "MFA already verified", 400);
        }

        // Fetch user MFA secret
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { mfaSecret: true },
        });

        if (!user || !user.mfaSecret) {
            return sendError(res, "MFA Not Enabled", "MFA not set up for this user", 400);
        }

        // Verify MFA Code using speakeasy
        const verified = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: "base32",
            token: mfaCode,
            window: 1, // allow small time drift
        });

        if (!verified) {
            return sendError(res, "Invalid Code", "MFA code is incorrect", 401);
        }

        // Mark MFA as verified
        await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: {
                mfaVerified: true,
                status: 'AWAITING_ADMIN_APPROVAL'
            },
        });

        return sendSuccess(res, { withdrawalRequestId }, "MFA verified successfully");
    } catch (error) {
        console.error(error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

export async function approveWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;
        if (!withdrawalRequestId) {
            return sendError(res, "Missing fields", "withdrawalRequestId is required", 400);
        }

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);
        if (!withdrawalRequestId) {
            return sendError(res, "Missing fields", "withdrawalRequestId is required", 400);
        }

        // Load request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest) {
            return sendError(res, "Not Found", "Withdrawal request not found", 404);
        }

        // Ensure it's ready for admin approval
        if (withdrawalRequest.status !== "AWAITING_ADMIN_APPROVAL") {
            return sendError(
                res,
                "Invalid Request",
                `Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: ${withdrawalRequest.status}`,
                400
            );
        }

        if (!withdrawalRequest.emailVerified) {
            return sendError(res, "Not Verified", "Email OTP not verified", 400);
        }

        if (!withdrawalRequest.mfaVerified) {
            return sendError(res, "Not Verified", "MFA not verified", 400);
        }

        // fetch sender vault
        const senderVault = await prisma.userVault.findFirst({
            where: { userId: withdrawalRequest.userId },
        });
        if (!senderVault) {
            return sendError(res, "Sender vault not found", "Bad Request", 400);
        }

        // fetch recipient user first
        const recipientUser = await prisma.user.findUnique({
            where: { prosperaId: withdrawalRequest.destination },
            select: { id: true },
        });
        if (!recipientUser) {
            return sendError(res, "Recipient account not found", "Bad Request", 400);
        }

        // fetch recipient vault
        const recipientVault = await prisma.userVault.findFirst({
            where: { userId: recipientUser.id },
        });
        if (!recipientVault) {
            return sendError(res, "Recipient vault not found", "Bad Request", 400);
        }


        // Execute transfer atomically
        await prisma.$transaction(async (tx) => {
            // re-read inside transaction (best practice)
            const wr = await tx.cryptoWithdrawalRequest.findUnique({
                where: { id: withdrawalRequestId },
            });

            const transferAmount = wr.amount; // Prisma Decimal
            const senderId = wr.userId;

            // ensure sender holdings exist
            const sender = await tx.tokenHoldings.findUnique({
                where: { userId: senderId },
                select: { liquidTokens: true },
            });

            if (!sender) {
                // mark failed and abort
                await tx.cryptoWithdrawalRequest.update({
                    where: { id: wr.id },
                    data: { status: "FAILED", processedAt: new Date() },
                });
                throw new Error("Sender token account not found");
            }

            if (sender.liquidTokens.lt(transferAmount)) {
                await tx.cryptoWithdrawalRequest.update({
                    where: { id: wr.id },
                    data: { status: "FAILED", processedAt: new Date() },
                });
                throw new Error("Insufficient balance");
            }

            // find recipient user by prosperaId (destination stores prosperaId)
            const recipientUser = await tx.user.findUnique({
                where: { prosperaId: wr.destination },
                select: { id: true },
            });

            if (!recipientUser) {
                await tx.cryptoWithdrawalRequest.update({
                    where: { id: wr.id },
                    data: { status: "FAILED", processedAt: new Date() },
                });
                throw new Error("Recipient account not found");
            }

            const recipientId = recipientUser.id;

            // Deduct from sender
            await tx.tokenHoldings.update({
                where: { userId: senderId },
                data: { liquidTokens: { decrement: transferAmount } },
            });

            // Credit recipient (upsert)
            await tx.tokenHoldings.upsert({
                where: { userId: recipientId },
                update: { liquidTokens: { increment: transferAmount } },
                create: {
                    userId: recipientId,
                    liquidTokens: transferAmount,
                },
            });

            // Mark request completed and add internal txId
            await tx.cryptoWithdrawalRequest.update({
                where: { id: wr.id },
                data: {
                    status: "COMPLETED",
                },
            });

            await createTransaction({
                userId: senderId,
                vaultId: senderVault.id,
                tokenNetworkId: wr.tokenNetworkId,
                type: "TRANSFER",
                status: "COMPLETED",
                amount: transferAmount,
                metadata: {
                    withdrawalRequestId: wr.id,
                    role: "SENDER",
                    approvedBy: "ADMIN",
                },
            });

            await createTransaction({
                userId: recipientId,
                vaultId: recipientVault.id,
                tokenNetworkId: wr.tokenNetworkId,
                type: "TRANSFER",
                status: "COMPLETED",
                amount: transferAmount,
                metadata: {
                    withdrawalRequestId: wr.id,
                    role: "RECIPIENT",
                    approvedBy: "ADMIN",
                },
            });
        }, {
            maxWait: 10000,   // how long to wait to acquire a transaction (default 2000ms)
            timeout: 20000,   // transaction must finish within 20s (default 5000ms)
        });

        return sendSuccess(res, { withdrawalRequestId }, "Transfer executed and completed");
    } catch (error) {
        console.error(error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import speakeasy from 'speakeasy';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { generateOTP, sendOTPByEmail } from '../../utils/otp.js';
import { Prisma } from '@prisma/client';
import { createFiatTransaction, createTransaction } from '../../models/transaction.model.js';
import { getCryptoExchangeRate, getProsperaTokenprice, getPusdTokenNetworkId, getTokenNetwork } from '../../models/wallet.models.js';
import { Decimal } from '@prisma/client/runtime/library';
import { fireblocks, getAdminVaultId } from '../../services/fireblock/index.js';
import { getBankAccountById, getEncryptedCardById, getDecryptedCard } from '../../models/payment.model.js';
import { getTimezone } from '../../utils/index.js';
import { getUserLatestSession } from '../../models/user.models.js';
import { validateBankAccountTrnxData } from '../../utils/bank.utils.js';
import { validateCardTrnxData } from '../../utils/card.encryption.js';
import { generatePurchasePDF } from '../../services/pdf/receipt.js';
import { getActiveAdminBank } from '../../models/adminBank.model.js';

/**
 * @swagger
 * /withdraw/prospera-trns/request:
 *   post:
 *     summary: Initiate a Prospera transfer
 *     description: >
 *       Initiates a transfer of PROSPERA tokens from the authenticated user's account to another user identified by their `prosperaId`.  
 *       The transfer request is created in `PENDING_VERIFICATION` state and requires OTP verification to complete.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - transferAmount
 *               - prosperaId
 *             properties:
 *               transferAmount:
 *                 type: string
 *                 example: "1.5"
 *                 description: Amount of PROSPERA tokens to transfer
 *               prosperaId:
 *                 type: string
 *                 example: "PROSPERA-513A4D4F-6D4E-4E09-935B-9C67D6754CD7"
 *                 description: Unique Prospera ID of the recipient
 *     responses:
 *       200:
 *         description: Transfer request created and awaiting verification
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
 *                   example: "Transfer Request Created. Awaiting Verification."
 *                 data:
 *                   type: object
 *                   properties:
 *                     success:
 *                       type: boolean
 *                       example: true
 *                     transferred:
 *                       type: string
 *                       example: "1"
 *                     withdrawalRequest:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmetxk2540002bmkkqwq42a9h"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         amount:
 *                           type: string
 *                           example: "1"
 *                         tokenNetworkId:
 *                           type: string
 *                           example: "cmett49kg0003bmyc1l283q8d"
 *                         destination:
 *                           type: string
 *                           example: "PROSPERA-513A4D4F-6D4E-4E09-935B-9C67D6754CD7"
 *                         emailVerified:
 *                           type: boolean
 *                           example: false
 *                         mfaVerified:
 *                           type: boolean
 *                           example: false
 *                         status:
 *                           type: string
 *                           example: "PENDING_VERIFICATION"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-08-27T12:07:25.145Z"
 *                         updatedAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-08-27T12:07:25.145Z"
 *       400:
 *         description: Bad Request - Missing or invalid fields
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "All fields are required"
 *               error: "Bad Request"
 *       401:
 *         description: Unauthorized - User not found or not authenticated
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "User not found"
 *               error: "Unauthorized"
 *       500:
 *         description: Internal Server Error - could not process transfer
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Internal Server Error"
 *               error: "Server Error"
 */
export async function initiateProsperaTransfer(req, res) {
    try {
        const { userId, sessionId } = req.user;
        const { transferAmount, prosperaId } = req.body;

        if (!transferAmount || !prosperaId) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        if (!userId || !sessionId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        // Validate amount
        const amount = Number(transferAmount);
        if (isNaN(amount) || amount <= 0) {
            return sendError(res, "Invalid transfer amount", "Bad Request", 400);
        }
        if (amount < 0.01) { // example: min transfer amount
            return sendError(res, "Transfer amount must be at least 0.01", "Bad Request", 400);
        }

        const tokenNetworkId = await getPusdTokenNetworkId();

        const amountDecimal = new Prisma.Decimal(amount);

        // fetch sender user for email/phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true, prosperaId: true },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const senderVault = await prisma.userVault.findFirst({
            where: { userId: userId },
        });
        if (!senderVault) {
            return sendError(res, "Sender vault not found", "Bad Request", 400);
        }

        const senderHoldings = await prisma.tokenHoldings.findUnique({
            where: { userId },
            select: { liquidTokens: true },
        });

        if (!senderHoldings) {
            return sendError(res, "Sender token account not found", "Bad Request", 400);
        }

        if (senderHoldings.liquidTokens.lt(amountDecimal)) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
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
            const withdrawalRequest = await tx.cryptoWithdrawalRequest.create({
                data: {
                    userId,
                    amount: amountDecimal,
                    tokenNetworkId,
                    destination: prosperaId,
                    requestType: 'TRANSFER',
                },
            });

            const transaction = await createTransaction({
                userId,
                vaultId: senderVault.id,
                tokenNetworkId: tokenNetworkId,
                type: "TRANSFER",
                status: "PENDING",
                amount: amountDecimal,
                sourceAddress: user.prosperaId,
                destinationAddress: prosperaId,
                metadata: {
                    withdrawalRequestId: withdrawalRequest.id,
                    role: "SENDER",
                },
                sessionId: sessionId,
            });

            await tx.cryptoWithdrawalRequest.update({
                where: { id: withdrawalRequest.id },
                data: { transactionId: transaction.id },
            });

            return { success: true, transferred: amountDecimal.toString(), withdrawalRequest };
        }, {
            maxWait: 10000,   // how long to wait to acquire a transaction (default 2000ms)
            timeout: 20000,   // transaction must finish within 20s (default 5000ms)
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'CRYPTO_WITHDRAWAL', timezone);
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
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

async function executeProsperaTransferTransaction({ withdrawalRequestId, userId }) {
    return prisma.$transaction(
        async (tx) => {
            // Re-read withdrawal request
            const wr = await tx.cryptoWithdrawalRequest.findUnique({
                where: { id: withdrawalRequestId },
                include: { transaction: true },
            });

            if (!wr) throw new Error("Withdrawal request not found");

            const transferAmount = wr.amount;
            const senderId = wr.userId;

            // Ensure sender holdings exist
            const sender = await tx.tokenHoldings.findUnique({
                where: { userId: senderId },
                select: { liquidTokens: true },
            });

            if (!sender) {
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

            // 🔹 Fetch recipient user by prosperaId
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

            // 🔹 Fetch recipient vault
            const recipientVault = await tx.userVault.findFirst({
                where: { userId: recipientUser.id },
            });
            if (!recipientVault) {
                await tx.cryptoWithdrawalRequest.update({
                    where: { id: wr.id },
                    data: { status: "FAILED", processedAt: new Date() },
                });
                throw new Error("Recipient vault not found");
            }

            // Deduct from sender
            await tx.tokenHoldings.update({
                where: { userId: senderId },
                data: { liquidTokens: { decrement: transferAmount } },
            });

            // Credit recipient
            await tx.tokenHoldings.upsert({
                where: { userId: recipientUser.id },
                update: { liquidTokens: { increment: transferAmount } },
                create: { userId: recipientUser.id, liquidTokens: transferAmount },
            });

            // Mark withdrawal request completed
            await tx.cryptoWithdrawalRequest.update({
                where: { id: wr.id },
                data: {
                    status: "COMPLETED",
                    updatedAt: new Date(),
                },
            });

            // Update related transaction
            await tx.cryptoTransaction.update({
                where: { id: wr.transactionId },
                data: {
                    status: "COMPLETED",
                    updatedAt: new Date(),
                    metadata: {
                        ...(wr.transaction?.metadata ?? {})
                    },
                },
            });

            // Create mirrored recipient transaction
            await createTransaction({
                userId: recipientUser.id,
                vaultId: recipientVault.id,
                tokenNetworkId: wr.tokenNetworkId,
                type: "TRANSFER",
                status: "COMPLETED",
                amount: transferAmount,
                metadata: {
                    withdrawalRequestId: wr.id,
                    role: "RECIPIENT",
                },
            });
        },
        {
            maxWait: 10000,
            timeout: 20000,
        }
    );
}

async function executeCryptoConversion({ withdrawal }) {
    return prisma.$transaction(async (tx) => {
        // Deduct from PUSD holdings
        await tx.tokenHoldings.update({
            where: { userId: withdrawal.userId },
            data: {
                liquidTokens: { decrement: withdrawal.amount },
            },
        });

        // Fetch linked transaction
        const transaction = await tx.cryptoTransaction.findUnique({
            where: { id: withdrawal.transactionId },
        });

        if (!transaction) {
            throw new Error("Transaction not found for withdrawal");
        }

        // Fetch receiving wallet (based on userVault + destination network)
        const vault = await tx.userVault.findUnique({
            where: { userId: withdrawal.userId },
        });

        if (!vault) {
            throw new Error("User vault not found");
        }

        const receivingWallet = await tx.wallet.findUnique({
            where: {
                userVaultId_tokenNetworkId: {
                    userVaultId: vault.id,
                    tokenNetworkId: withdrawal.destination, // destination is tokenNetworkId
                },
            },
        });

        if (!receivingWallet) {
            throw new Error("Receiving wallet not found");
        }

        // Credit converted token to receiving wallet
        await tx.wallet.update({
            where: { id: receivingWallet.id },
            data: {
                amount: { increment: transaction.amount },
            },
        });

        // Mark withdrawal as completed
        const updatedWithdrawal = await tx.cryptoWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: {
                status: "COMPLETED",
                updatedAt: new Date(),
            },
        });

        // Mark transaction as completed
        await tx.cryptoTransaction.update({
            where: { id: withdrawal.transactionId },
            data: {
                status: "COMPLETED",
                updatedAt: new Date(),
            },
        });

        return {
            updatedWithdrawal,
            receivingWalletId: receivingWallet.id,
        };
    },
        {
            maxWait: 10000,
            timeout: 20000,
        }
    );
}

async function executeCryptoWithdrawal({ withdrawal }) {
    try {
        const tokenNetwork = await prisma.tokenNetwork.findUnique({
            where: { id: withdrawal.tokenNetworkId },
        });
        if (!tokenNetwork) {
            throw new Error("Token network not found");
        }

        const adminVaultId = await getAdminVaultId();

        // 2. Initiate Fireblocks transfer
        const txPayload = {
            assetId: tokenNetwork.fireblocksAssetId,
            source: {
                type: "VAULT_ACCOUNT",
                id: adminVaultId, // user's Fireblocks vault
            },
            destination: {
                type: "ONE_TIME_ADDRESS",
                oneTimeAddress: {
                    address: withdrawal.destination,
                },
            },
            amount: withdrawal.amount.toString(),
            extraParameters: {
                customerRefId: withdrawal.id,
            },
        };


        await fireblocks.createTransaction(txPayload);

        // 3. Update withdrawal with Fireblocks txId and status = PROCESSING
        const updated = await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: {
                status: "PROCESSING",
            },
        });

        return {
            withdrawalRequest: updated
        }
    } catch (error) {
        console.error("executeCryptoWithdrawal error:", error);
        throw new Error("Error completing crypto Withdrawal.");
    }
}

/**
 * @swagger
 * /withdraw/verify-email:
 *   post:
 *     summary: Verify withdrawal email OTP
 *     description: Verifies the OTP sent to the user's registered email for a crypto withdrawal request. Marks `emailVerified` as true once verified.  
 *                  If MFA is also verified, withdrawal can proceed; otherwise, MFA verification is still required.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *               - otp
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the withdrawal request
 *                 example: "cuid12345"
 *               otp:
 *                 type: string
 *                 description: One-time password sent to the user's email
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email OTP verified successfully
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
 *                   examples:
 *                     emailOnly:
 *                       summary: Email verified but MFA still pending
 *                       value: "Email verified successfully. MFA is still pending."
 *                     bothVerified:
 *                       summary: Email + MFA verified
 *                       value: "Email and MFA both verified. Ready for admin approval."
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalRequestId:
 *                       type: string
 *                       example: "cmfdt1sxz0002bm9r0mray1jv"
 *                     mfaVerified:
 *                       type: boolean
 *                       example: true
 *                     receiverUser:
 *                       type: object
 *                       nullable: true
 *                       description: Present only if both email and MFA verified
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfcguxgs000y8j0860lhwxpk"
 *                         name:
 *                           type: string
 *                           example: "Kamal"
 *                         email:
 *                           type: string
 *                           example: "kamal@prospera.global"
 *                         prosperaId:
 *                           type: string
 *                           example: "kamal1@pusd.global"
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       description: Present only if both email and MFA verified
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfdt1wn10004bm9rdlexekyg"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         vaultId:
 *                           type: string
 *                           example: "cmer14diu000ibm0a5nu7zez0"
 *                         tokenNetworkId:
 *                           type: string
 *                           example: "cmett49kg0003bmyc1l283q8d"
 *                         type:
 *                           type: string
 *                           example: "TRANSFER"
 *                         status:
 *                           type: string
 *                           example: "PENDING"
 *                         amount:
 *                           type: string
 *                           example: "10"
 *                         sourceAddress:
 *                           type: string
 *                           example: "anshul@pusd.global"
 *                         destinationAddress:
 *                           type: string
 *                           example: "kamal1@pusd.global"
 *                         metadata:
 *                           type: object
 *                           example:
 *                             role: "SENDER"
 *                             withdrawalRequestId: "cmfdt1sxz0002bm9r0mray1jv"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-10T09:56:39.477Z"
 *                         updatedAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-10T09:56:39.477Z"
 *       400:
 *         description: Bad Request (missing fields, invalid OTP, or already verified)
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
 *                   example: Invalid OTP
 *                 message:
 *                   type: string
 *                   example: The provided OTP is incorrect
 *       401:
 *         description: Unauthorized (OTP not found or expired, unauthorized user)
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
 *                   example: Unauthorized
 *                 message:
 *                   type: string
 *                   example: OTP expired
 *       404:
 *         description: Withdrawal request not found or does not belong to user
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
 *                   example: Not Found
 *                 message:
 *                   type: string
 *                   example: Withdrawal request not found
 *       500:
 *         description: Internal server error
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
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Something went wrong
 */
export async function verifyWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, otp } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !otp) {
            return sendError(res, "withdrawalRequestId and otp are required", "Missing fields", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        if (withdrawalRequest.emailVerified) {
            return sendError(res, "Email OTP already verified", "Already Verified", 400);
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
            return sendError(res, "No OTP found for withdrawal", "OTP not found", 401);
        }

        if (new Date(record.expiresAt) < new Date()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, 'OTP expired', 'Unauthorized', 401);
        }

        if (record.code !== otp) {
            return sendError(res, "The provided OTP is incorrect", "Invalid OTP", 400);
        }

        // Mark emailVerified = true
        const updatedWithdrawal = await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: {
                emailVerified: true,
                status: withdrawalRequest.mfaVerified
                    ? "PROCESSING"
                    : "PENDING_VERIFICATION",
            },
        });

        // Consume OTP (delete after success)
        await prisma.userOtp.delete({ where: { id: record.id } });

        // Response depends on mfa verification status
        let extraData = {};
        let message;

        if (updatedWithdrawal.emailVerified && updatedWithdrawal.mfaVerified) {
            if (updatedWithdrawal.requestType === 'TRANSFER') {
                await executeProsperaTransferTransaction({
                    withdrawalRequestId,
                    userId,
                });
                // Fetch receiver user + transaction
                const receiverUser = await prisma.user.findUnique({
                    where: { prosperaId: updatedWithdrawal.destination },
                    select: { id: true, name: true, email: true, prosperaId: true },
                });

                extraData.receiverUser = receiverUser;
            }
            else if (updatedWithdrawal.requestType === 'CONVERT') {
                await executeCryptoConversion({ withdrawal: updatedWithdrawal })
            }
            else if (updatedWithdrawal.requestType === 'WITHDRAW') {
                await executeCryptoWithdrawal({ withdrawal: updatedWithdrawal });
            }

            const transaction = await prisma.cryptoTransaction.findUnique({
                where: { id: updatedWithdrawal.transactionId },
                include: {
                    tokenNetwork: {
                        include: {
                            token: true,
                            network: true,
                        },
                    },
                },
            });

            extraData.transaction = transaction;

            message = "Email + MFA verified. Transaction executed successfully.";
        } else {
            message = 'Email verified successfully. MFA still pending.';
        }

        return sendSuccess(
            res,
            { withdrawalRequestId, mfaVerified: updatedWithdrawal.mfaVerified, ...extraData },
            message
        );
    } catch (error) {
        console.error(error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

/**
 * @swagger
 * /withdraw/resend-email-otp:
 *   post:
 *     summary: Resend withdrawal email OTP
 *     description: Resends a new OTP to the user's registered email for crypto withdrawal verification.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OTP resent successfully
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
 *                   example: Withdrawal OTP resent successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     email:
 *                       type: string
 *                       example: johndoe@example.com
 *       400:
 *         description: User not found or missing email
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
 *                   example: Bad Request
 *                 message:
 *                   type: string
 *                   example: User not found or missing email
 *       401:
 *         description: Unauthorized (missing or invalid token)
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
 *                   example: Unauthorized
 *                 message:
 *                   type: string
 *                   example: Unauthorized
 *       500:
 *         description: Internal Server Error (failed to send email or DB issue)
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
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 */
export async function resendWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        // Fetch user email & phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true },
        });

        if (!user || !user.email) {
            return sendError(res, "User not found or missing email", "Bad Request", 400);
        }

        // Generate new OTP
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 min

        const timezone = getTimezone(req);
        // Send OTP email
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, "CRYPTO_WITHDRAWAL", timezone);
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        // Save OTP in DB (upsert so existing record is replaced)
        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: "CRYPTO_WITHDRAWAL",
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
                purpose: "CRYPTO_WITHDRAWAL",
            },
        });

        return sendSuccess(res, { email: user.email }, "Withdrawal OTP resent successfully");
    } catch (error) {
        logger.error("Error in resendWithdrawalEmailOtp:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/verify-mfa:
 *   post:
 *     summary: Verify MFA code for a withdrawal request
 *     description: >
 *       Verifies the user's MFA (TOTP) code for a pending crypto withdrawal request.  
 *       Email OTP must be verified first before this step.  
 *       On success, the withdrawal request is updated to **AWAITING_ADMIN_APPROVAL**.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *               - mfaCode
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the withdrawal request
 *                 example: "wd_1234567890abcdef"
 *               mfaCode:
 *                 type: string
 *                 description: The 6-digit MFA code generated by the authenticator app
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: MFA verified successfully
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
 *                   examples:
 *                     mfaOnly:
 *                       summary: MFA verified, email pending
 *                       value: "MFA verified successfully. Email OTP is still pending."
 *                     bothVerified:
 *                       summary: MFA + Email verified
 *                       value: "Email and MFA both verified. Ready for admin approval."
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalRequestId:
 *                       type: string
 *                       example: "cmfdt1sxz0002bm9r0mray1jv"
 *                     mfaVerified:
 *                       type: boolean
 *                       example: true
 *                     receiverUser:
 *                       type: object
 *                       nullable: true
 *                       description: Present only if both email and MFA verified
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfcguxgs000y8j0860lhwxpk"
 *                         name:
 *                           type: string
 *                           example: "Kamal"
 *                         email:
 *                           type: string
 *                           example: "kamal@prospera.global"
 *                         prosperaId:
 *                           type: string
 *                           example: "kamal1@pusd.global"
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       description: Present only if both email and MFA verified
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfdt1wn10004bm9rdlexekyg"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         vaultId:
 *                           type: string
 *                           example: "cmer14diu000ibm0a5nu7zez0"
 *                         tokenNetworkId:
 *                           type: string
 *                           example: "cmett49kg0003bmyc1l283q8d"
 *                         type:
 *                           type: string
 *                           example: "TRANSFER"
 *                         status:
 *                           type: string
 *                           example: "PENDING"
 *                         amount:
 *                           type: string
 *                           example: "10"
 *                         sourceAddress:
 *                           type: string
 *                           example: "anshul@pusd.global"
 *                         destinationAddress:
 *                           type: string
 *                           example: "kamal1@pusd.global"
 *                         metadata:
 *                           type: object
 *                           example:
 *                             role: "SENDER"
 *                             withdrawalRequestId: "cmfdt1sxz0002bm9r0mray1jv"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-10T09:56:39.477Z"
 *                         updatedAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-10T09:56:39.477Z"
 *       400:
 *         description: Missing fields, MFA not enabled, or already verified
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
 *                   example: MFA Not Enabled
 *                 message:
 *                   type: string
 *                   example: MFA not set up for this user
 *       401:
 *         description: Unauthorized or Invalid MFA code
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
 *                   example: Invalid Code
 *                 message:
 *                   type: string
 *                   example: MFA code is incorrect
 *       403:
 *         description: Email OTP not verified yet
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
 *                   example: Forbidden
 *                 message:
 *                   type: string
 *                   example: Email OTP not verified yet
 *       404:
 *         description: Withdrawal request not found or does not belong to user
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
 *                   example: Not Found
 *                 message:
 *                   type: string
 *                   example: Withdrawal request not found
 *       500:
 *         description: Internal server error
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
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Something went wrong
 */
export async function verifyWithdrawalMfa(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, mfaCode } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !mfaCode) {
            return sendError(res, "withdrawalRequestId and mfaCode are required", "Missing fields", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        if (withdrawalRequest.mfaVerified) {
            return sendError(res, "MFA already verified", "Already Verified", 400);
        }

        // Fetch user MFA secret
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { mfaSecret: true },
        });

        if (!user || !user.mfaSecret) {
            return sendError(res, "MFA not set up for this user", "MFA Not Enabled", 400);
        }

        // Verify MFA Code
        const verified = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: "base32",
            token: mfaCode,
            window: 1, // allow small time drift
        });

        if (!verified) {
            return sendError(res, "MFA code is incorrect", "Invalid Code", 401);
        }

        // Mark MFA as verified
        const updatedWithdrawal = await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: {
                mfaVerified: true,
                status: withdrawalRequest.emailVerified
                    ? "PROCESSING"
                    : "PENDING_VERIFICATION",
            },
        });

        let extraData = {};
        let message;

        if (updatedWithdrawal.emailVerified && updatedWithdrawal.mfaVerified) {
            if (updatedWithdrawal.requestType === 'TRANSFER') {
                await executeProsperaTransferTransaction({
                    withdrawalRequestId,
                    userId,
                });
                // Fetch receiver user + transaction
                const receiverUser = await prisma.user.findUnique({
                    where: { prosperaId: updatedWithdrawal.destination },
                    select: { id: true, name: true, email: true, prosperaId: true },
                });

                extraData.receiverUser = receiverUser;
            }
            else if (updatedWithdrawal.requestType === 'CONVERT') {
                await executeCryptoConversion({ withdrawal: updatedWithdrawal })
            }

            else if (updatedWithdrawal.requestType === 'WITHDRAW') {
                await executeCryptoWithdrawal({ withdrawal: updatedWithdrawal });
            }

            const transaction = await prisma.cryptoTransaction.findUnique({
                where: { id: updatedWithdrawal.transactionId },
                include: {
                    tokenNetwork: {
                        include: {
                            token: true,
                            network: true,
                        },
                    },
                },
            });

            extraData.transaction = transaction;
            message = "Email + MFA verified. Transaction executed successfully.";
        } else {
            message = 'MFA verified successfully. Email OTP still pending.';
        }

        return sendSuccess(
            res,
            { withdrawalRequestId, mfaVerified: updatedWithdrawal.mfaVerified, ...extraData },
            message
        );
    } catch (error) {
        console.error(error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/prospera-trns/request-complete:
 *   post:
 *     summary: Approve a crypto withdrawal request
 *     description: >
 *       Admin-only endpoint to approve and execute a pending withdrawal request.  
 *       This deducts the requested amount from the sender’s holdings and credits it to the recipient.  
 *       Only withdrawal requests in **AWAITING_ADMIN_APPROVAL** state with both **Email OTP** and **MFA verified** can be approved.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the withdrawal request to approve
 *                 example: "wr_1234567890abcdef"
 *     responses:
 *       200:
 *         description: Withdrawal approved and completed successfully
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
 *                   example: Transfer executed and completed
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalRequestId:
 *                       type: string
 *                       example: "wr_1234567890abcdef"
 *       400:
 *         description: Invalid request state / Missing fields / Not verified / Insufficient balance
 *       401:
 *         description: Unauthorized (user not logged in or not admin)
 *       404:
 *         description: Withdrawal request not found / Recipient not found / Sender vault not found
 *       500:
 *         description: Internal server error
 */
export async function approveProsperaTransferRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);
        if (!withdrawalRequestId) {
            return sendError(res, "withdrawalRequestId is required", "Missing fields", 400);
        }

        // Load request
        const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        if (withdrawalRequest.requestType !== "TRANSFER") {
            return sendError(res, "Only TRANSFER type withdrawals can be approved here", "Invalid Request", 400);
        }

        // Ensure it's ready for admin approval
        if (withdrawalRequest.status !== "AWAITING_ADMIN_APPROVAL") {
            return sendError(
                res,
                `Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: ${withdrawalRequest.status}`,
                "Invalid Request",
                400
            );
        }

        if (!withdrawalRequest.emailVerified) {
            return sendError(res, "Email OTP not verified", "Not Verified", 400);
        }

        if (!withdrawalRequest.mfaVerified) {
            return sendError(res, "MFA not verified", "Not Verified", 400);
        }

        const senderUser = await prisma.user.findUnique({
            where: { id: withdrawalRequest.userId },
            select: { prosperaId: true },
        });

        if (!senderUser || !senderUser.prosperaId) {
            return sendError(res, "Sender account not found", "Bad Request", 400);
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
                include: { transaction: true }
            });

            const transferAmount = wr.amount; // Prisma Decimal
            const senderId = wr.userId;
            const recipientId = recipientUser.id;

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
                    updatedAt: new Date(),
                },
            });

            await tx.cryptoTransaction.update({
                where: { id: wr.transactionId },
                data: {
                    status: "COMPLETED",
                    updatedAt: new Date(),
                    metadata: {
                        ...(wr.transaction?.metadata ?? {}),
                        approvedBy: "ADMIN",
                    },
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

/**
 * @swagger
 * /withdraw/crypto/request:
 *   post:
 *     summary: Initiate a crypto withdrawal
 *     description: >
 *       Initiates a new crypto withdrawal request for a user.  
 *       This will create a pending withdrawal, send an **Email OTP**,  
 *       and require subsequent verification steps (**Email OTP** and **MFA**)  
 *       before admin approval and execution.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - destination
 *               - tokenId
 *               - networkId
 *               - amount
 *             properties:
 *               destination:
 *                 type: string
 *                 description: Destination ProsperA ID or wallet address
 *                 example: "prospera_abc123"
 *               tokenId:
 *                 type: string
 *                 description: Token identifier
 *                 example: "usdt"
 *               networkId:
 *                 type: string
 *                 description: Blockchain network identifier
 *                 example: "ethereum"
 *               amount:
 *                 type: number
 *                 format: decimal
 *                 description: Amount to withdraw
 *                 example: 150.75
 *     responses:
 *       200:
 *         description: Withdrawal request created successfully, OTP sent to user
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
 *                   example: Withdrawal request initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "wr_1234567890abcdef"
 *                     userId:
 *                       type: string
 *                       example: "user_12345"
 *                     tokenNetworkId:
 *                       type: string
 *                       example: "tn_98765"
 *                     destination:
 *                       type: string
 *                       example: "prospera_abc123"
 *                     amount:
 *                       type: number
 *                       example: 150.75
 *       400:
 *         description: Invalid input (missing fields, invalid amount, insufficient balance, etc.)
 *       401:
 *         description: Unauthorized (user not authenticated)
 *       404:
 *         description: User vault not found
 *       500:
 *         description: Internal server error
 */
export async function initiateCryptoWithdrawal(req, res) {
    try {
        const { userId, sessionId } = req.user; // coming from auth middleware
        const { destination, tokenId, networkId, amount } = req.body;

        if (!userId || !sessionId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        // fetch sender user for email/phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        // 1. Validate input
        if (!destination || !tokenId || !networkId || !amount) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        if (isNaN(amount) || parseFloat(amount) <= 0) {
            return sendError(res, "Invalid withdrawal amount", "Bad Request", 400);
        }

        const tokenNetwork = await getTokenNetwork(tokenId, networkId);
        if (!tokenNetwork) {
            return sendError(res, "Invalid token or network", "Bad Request", 400);
        }

        const tokenNetworkId = tokenNetwork.id;

        // const isValid = await fireblocks.validateAddress(tokenNetwork.fireblocksAssetId, destination);
        // if (!isValid.valid) {
        //     return sendError(res, "Invalid or unsupported destination address", "Bad Request", 400);
        // }

        // 2. Check if user has enough balance
        const userVault = await prisma.userVault.findUnique({
            where: { userId },
            select: { id: true },
        });

        if (!userVault) {
            return sendError(res, "User vault not found", "Not Found", 404);
        }

        // 3. Get wallet inside that vault
        const wallet = await prisma.wallet.findUnique({
            where: {
                userVaultId_tokenNetworkId: {
                    userVaultId: userVault.id,
                    tokenNetworkId,
                },
            },
        });

        if (!wallet || wallet.amount.lt(amount)) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        // 3. Create withdrawal request
        const withdrawal = await prisma.cryptoWithdrawalRequest.create({
            data: {
                userId,
                tokenNetworkId,
                destination,
                amount: new Decimal(amount),
                requestType: 'WITHDRAW',
            },
        });

        const transaction = await createTransaction({
            userId,
            vaultId: userVault.id,
            tokenNetworkId: tokenNetworkId,
            type: "WITHDRAWAL",
            status: "PENDING",
            amount: new Decimal(amount),
            destinationAddress: destination,
            sessionId: sessionId,
        });

        await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: { transactionId: transaction.id },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'CRYPTO_WITHDRAWAL', timezone);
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

        return sendSuccess(res, withdrawal, "Withdrawal request initiated");
    } catch (error) {
        logger.error("Error in initiateCryptoWithdrawal:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/crypto/request-complete:
 *   post:
 *     summary: Approve a crypto withdrawal request
 *     description: >
 *       This endpoint allows an **admin** to approve a pending withdrawal request.  
 *       Once approved, a Fireblocks transaction is initiated and the withdrawal status is updated to `PROCESSING`.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalId
 *             properties:
 *               withdrawalId:
 *                 type: string
 *                 example: "clz9v6r8s0000yqxp23h3d9r0"
 *     responses:
 *       200:
 *         description: Withdrawal approved and sent to Fireblocks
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
 *                   example: Withdrawal approved and sent to Fireblocks
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "clz9v6r8s0000yqxp23h3d9r0"
 *                     status:
 *                       type: string
 *                       example: PROCESSING
 *       400:
 *         description: Bad Request - Missing or invalid withdrawalId, or invalid withdrawal state
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Unauthorized - Missing/invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Withdrawal not found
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
export async function approveCryptoWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalId } = req.body;
        if (!withdrawalId) {
            return sendError(res, "withdrawalId is required", "Bad Request", 400);
        }

        // 1. Fetch withdrawal
        const withdrawal = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalId },
            include: {
                user: true,
            },
        });

        if (!withdrawal) {
            return sendError(res, "Withdrawal not found", "Not Found", 404);
        }

        if (withdrawal.requestType !== "WITHDRAW") {
            return sendError(res, "Only WITHDRAW type withdrawals can be approved here", "Invalid Request", 400);
        }

        // Ensure it's ready for admin approval
        if (withdrawal.status !== "AWAITING_ADMIN_APPROVAL" && withdrawal.status !== "PROCESSING") {
            return sendError(
                res,
                `Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: ${withdrawal.status}`,
                "Invalid Request",
                400
            );
        }

        if (!withdrawal.emailVerified) {
            return sendError(res, "Email OTP not verified", "Not Verified", 400);
        }

        if (!withdrawal.mfaVerified) {
            return sendError(res, "MFA not verified", "Not Verified", 400);
        }

        const tokenNetwork = await prisma.tokenNetwork.findUnique({
            where: { id: withdrawal.tokenNetworkId },
        });
        if (!tokenNetwork) {
            return sendError(res, "Token network not found", "Bad Request", 400);
        }
        console.log(tokenNetwork);

        const adminVaultId = await getAdminVaultId();

        // 2. Initiate Fireblocks transfer
        const txPayload = {
            assetId: tokenNetwork.fireblocksAssetId,
            source: {
                type: "VAULT_ACCOUNT",
                id: adminVaultId, // user's Fireblocks vault
            },
            destination: {
                type: "ONE_TIME_ADDRESS",
                oneTimeAddress: {
                    address: withdrawal.destination,
                },
            },
            amount: withdrawal.amount.toString(),
            extraParameters: {
                customerRefId: withdrawal.id,
            },
        };


        const fireblocksTx = await fireblocks.createTransaction(txPayload);

        // 3. Update withdrawal with Fireblocks txId and status = PROCESSING
        const updated = await prisma.cryptoWithdrawalRequest.update({
            where: { id: withdrawalId },
            data: {
                status: "PROCESSING",
            },
        });

        return sendSuccess(res, updated, "Withdrawal approved and sent to Fireblocks");
    } catch (error) {
        console.error(error.response || error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/crypto/request-cancel:
 *   post:
 *     summary: Cancel a crypto withdrawal request
 *     description: Cancel a pending crypto withdrawal request initiated by the authenticated user. Only requests in **PENDING_VERIFICATION** can be cancelled by the requester.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the crypto withdrawal request to cancel
 *                 example: "cmf0wp4on0005bm4hg5mpiwc3"
 *     responses:
 *       200:
 *         description: Withdrawal request cancelled successfully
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
 *                   example: Withdrawal Request Cancelled
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalId:
 *                       type: string
 *                       example: "cmf0wp4on0005bm4hg5mpiwc3"
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       description: The related internal transaction that was cancelled (if any)
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmerdr3ow0004bmd731lnczgc"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         type:
 *                           type: string
 *                           example: "TRANSFER"
 *                         status:
 *                           type: string
 *                           example: "CANCELLED"
 *                         amount:
 *                           type: string
 *                           example: "10"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-08-25T17:17:29.072Z"
 *       400:
 *         description: Bad request (missing or invalid input, or request in invalid state)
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
 *                   example: Invalid Request
 *                 message:
 *                   type: string
 *                   example: Withdrawal must be in PENDING_VERIFICATION state. Current state PROCESSING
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
 *       403:
 *         description: Forbidden - user not allowed to cancel this withdrawal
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
 *                   example: Unauthorized to cancel this withdrawal
 *                 message:
 *                   type: string
 *                   example: You are not allowed to cancel this withdrawal
 *       404:
 *         description: Withdrawal request not found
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
 *                   example: Withdrawal not found
 *                 message:
 *                   type: string
 *                   example: Withdrawal not found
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
 *                 error:
 *                   type: string
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Something went wrong
 */
export async function cancelCryptoWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;

        if (!withdrawalRequestId) {
            return sendError(res, "withdrawalId is required", "Bad Request", 400);
        }

        const withdrawal = await prisma.cryptoWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
            include: {
                user: true,
            },
        });

        if (!withdrawal) {
            return sendError(res, "Withdrawal not found", "Not Found", 404);
        }

        if (withdrawal.userId !== userId) {
            return sendError(res, "Unauthorized to cancel this withdrawal", "Unauthorized", 403);
        }

        // Ensure it's ready for admin approval
        if (withdrawal.status !== "PENDING_VERIFICATION") {
            return sendError(
                res,
                `Withdrawal must be in PENDING_VERIFICATION state. Current state: ${withdrawal.status}`,
                "Invalid Request",
                400
            );
        }

        let transaction;
        await prisma.$transaction(async (tx) => {
            await tx.cryptoWithdrawalRequest.update({
                where: { id: withdrawal.id },
                data: {
                    status: "CANCELLED",
                    updatedAt: new Date(),
                },
            });

            if (withdrawal.transactionId) {
                transaction = await tx.cryptoTransaction.update({
                    where: { id: withdrawal.transactionId },
                    data: {
                        status: "CANCELLED",
                        updatedAt: new Date(),
                    },
                });
            }
        });

        return sendSuccess(res, { withdrawalId: withdrawal.id, transaction }, "Withdrawal Request Cancelled");
    } catch (error) {
        logger.error("Error in cancelCryptoWithdrawalRequest:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/requests:
 *   get:
 *     summary: Get all withdrawal requests FOR ADMIN
 *     description: Fetch a paginated list of withdrawal requests filtered by request type and status.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: requestType
 *         required: true
 *         schema:
 *           type: string
 *           example: TRANSFER
 *         description: Type of withdrawal request (e.g., TRANSFER, WITHDRAWAL).
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *           example: AWAITING_ADMIN_APPROVAL
 *         description: Status of withdrawal requests to filter.
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination.
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of records per page.
 *     responses:
 *       200:
 *         description: Withdrawal requests fetched successfully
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
 *                   example: Withdrawal requests fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             example: cmf0zam3n001k5t08vxe0t7wl
 *                           userId:
 *                             type: string
 *                             example: cmf0xnqj0000a5t08th2mv9w4
 *                           amount:
 *                             type: string
 *                             example: "5"
 *                           tokenNetworkId:
 *                             type: string
 *                             example: cmett49kg0003bmyc1l283q8d
 *                           destination:
 *                             type: string
 *                             example: PROSPERA-94129EFD-9245-4F8A-A366-F3B54EB01FC9
 *                           status:
 *                             type: string
 *                             example: AWAITING_ADMIN_APPROVAL
 *                           requestType:
 *                             type: string
 *                             example: TRANSFER
 *                           emailVerified:
 *                             type: boolean
 *                             example: true
 *                           mfaVerified:
 *                             type: boolean
 *                             example: true
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                             example: 2025-09-01T10:30:26.915Z
 *                           updatedAt:
 *                             type: string
 *                             format: date-time
 *                             example: 2025-09-01T10:31:24.817Z
 *                           user:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                                 example: cmf0xnqj0000a5t08th2mv9w4
 *                               email:
 *                                 type: string
 *                                 example: mdamir@prospera.global
 *                               prosperaId:
 *                                 type: string
 *                                 example: PROSPERA-123B7F61-4337-475B-AA31-BD16C3CBC155
 *                               name:
 *                                 type: string
 *                                 example: md amir
 *                               phoneNumber:
 *                                 type: string
 *                                 example: +918757358034
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                           example: 3
 *                         page:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalPages:
 *                           type: integer
 *                           example: 1
 *       400:
 *         description: Validation Error - Missing requestType
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *       500:
 *         description: Internal Server Error
 */
export async function getAllWithdrawRequests(req, res) {
    try {
        const { requestType, status, page = 1, limit = 10 } = req.query;

        if (!requestType) {
            return sendError(res, "Validation Error", "requestType is required", 400);
        }

        const pageNumber = parseInt(page, 10) || 1;
        const pageSize = parseInt(limit, 10) || 10;
        const skip = (pageNumber - 1) * pageSize;

        const [requests, totalCount] = await Promise.all([
            prisma.cryptoWithdrawalRequest.findMany({
                where: {
                    requestType,
                    status: status || "AWAITING_ADMIN_APPROVAL",
                },
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            prosperaId: true,
                            name: true,
                            phoneNumber: true,
                        },
                    },
                },
                orderBy: { createdAt: "desc" },
                skip,
                take: pageSize,
            }),
            prisma.cryptoWithdrawalRequest.count({
                where: {
                    requestType,
                    status: status || "AWAITING_ADMIN_APPROVAL",
                },
            }),
        ]);

        return sendSuccess(res, {
            data: requests,
            pagination: {
                total: totalCount,
                page: pageNumber,
                limit: pageSize,
                totalPages: Math.ceil(totalCount / pageSize),
            },
        }, "Withdrawal requests fetched successfully");
    } catch (error) {
        logger.error("Error in getAllWithdrawRequests:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/transcations:
 *   get:
 *     summary: Get user withdrawal requests
 *     description: Fetch a paginated list of withdrawal requests for the authenticated user, optionally filtered by status.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *           enum: [PENDING_VERIFICATION, AWAITING_ADMIN_APPROVAL, PROCESSING, APPROVED, REJECTED, COMPLETED, FAILED]
 *           example: PENDING_VERIFICATION
 *         description: Filter withdrawal requests by status.
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination.
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of records per page.
 *     responses:
 *       200:
 *         description: User withdrawal requests fetched successfully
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
 *                   example: User withdrawal requests fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             example: cmf0wp4on0005bm4hg5mpiwc3
 *                           userId:
 *                             type: string
 *                             example: cmer146vw0008bm0ain16nbef
 *                           amount:
 *                             type: string
 *                             example: "100"
 *                           tokenNetworkId:
 *                             type: string
 *                             example: cmett49kg0003bmyc1l283q8d
 *                           destination:
 *                             type: string
 *                             example: PROSPERA-513A4D4F-6D4E-4E09-935B-9C67D6754CD7
 *                           status:
 *                             type: string
 *                             enum: [PENDING_VERIFICATION, AWAITING_ADMIN_APPROVAL, PROCESSING, APPROVED, REJECTED, COMPLETED, FAILED]
 *                             example: PENDING_VERIFICATION
 *                           requestType:
 *                             type: string
 *                             example: TRANSFER
 *                           emailVerified:
 *                             type: boolean
 *                             example: false
 *                           mfaVerified:
 *                             type: boolean
 *                             example: false
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                             example: 2025-09-01T09:17:45.335Z
 *                           updatedAt:
 *                             type: string
 *                             format: date-time
 *                             example: 2025-09-01T09:17:45.335Z
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                           example: 20
 *                         page:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalPages:
 *                           type: integer
 *                           example: 2
 *       400:
 *         description: Validation Error - Invalid status
 *       401:
 *         description: Unauthorized - User authentication required
 *       500:
 *         description: Internal Server Error
 */
export async function getUserWithdrawRequests(req, res) {
    try {
        const { userId } = req.user || {};
        const { status, page = 1, limit = 10 } = req.query;

        if (!userId) {
            return sendError(res, "Unauthorized", "User authentication required", 401);
        }

        const VALID_STATUSES = [
            "PENDING_VERIFICATION",
            "AWAITING_ADMIN_APPROVAL",
            "PROCESSING",
            "APPROVED",
            "REJECTED",
            "COMPLETED",
            "FAILED",
        ];

        // Validate status if provided
        if (status && !VALID_STATUSES.includes(status)) {
            return sendError(res, "Validation Error", `Invalid status: ${status}`, 400);
        }

        const pageNumber = parseInt(page, 10) || 1;
        const pageSize = parseInt(limit, 10) || 10;
        const skip = (pageNumber - 1) * pageSize;

        const [requests, totalCount] = await Promise.all([
            prisma.cryptoWithdrawalRequest.findMany({
                where: {
                    userId,
                    ...(status ? { status } : {}), // optional filter by status
                },
                orderBy: { createdAt: "desc" },
                skip,
                take: pageSize,
            }),
            prisma.cryptoWithdrawalRequest.count({
                where: {
                    userId,
                    ...(status ? { status } : {}),
                },
            }),
        ]);

        return sendSuccess(res, {
            data: requests,
            pagination: {
                total: totalCount,
                page: pageNumber,
                limit: pageSize,
                totalPages: Math.ceil(totalCount / pageSize),
            },
        }, "User withdrawal requests fetched successfully");
    } catch (error) {
        logger.error("Error in getUserWithdrawRequests:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/crypto/convert/request:
 *   post:
 *     summary: Initiate a crypto conversion request
 *     description: Convert **PUSD** into another supported crypto token. The request creates a `CONVERT` withdrawal record, transaction entry, and sends an OTP for verification.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - toTokenId
 *               - toNetworkId
 *               - amount
 *             properties:
 *               toTokenId:
 *                 type: string
 *                 description: ID of the target token
 *                 example: "cmer4ln2j00hpbm3y1m3krww1"
 *               toNetworkId:
 *                 type: string
 *                 description: ID of the target token's network
 *                 example: "cmer4ln2j00hpbm3y1m3krww1"
 *               amount:
 *                 type: number
 *                 format: decimal
 *                 description: Amount of PUSD to convert
 *                 example: 1
 *     responses:
 *       201:
 *         description: Conversion request initiated successfully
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
 *                   example: Conversion request initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     conversion:
 *                       type: object
 *                       description: The created conversion request
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfw1ihyt0002bmnoe8m1brhq"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         amount:
 *                           type: string
 *                           example: "1"
 *                         tokenNetworkId:
 *                           type: string
 *                           example: "cmett49kg0003bmyc1l283q8d"
 *                         destination:
 *                           type: string
 *                           example: "cmer4ln2j00hpbm3y1m3krww1"
 *                         status:
 *                           type: string
 *                           example: "PENDING_VERIFICATION"
 *                         requestType:
 *                           type: string
 *                           example: "CONVERT"
 *                         transactionId:
 *                           type: string
 *                           nullable: true
 *                         emailVerified:
 *                           type: boolean
 *                           example: false
 *                         mfaVerified:
 *                           type: boolean
 *                           example: false
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-23T04:13:25.493Z"
 *                     transaction:
 *                       type: object
 *                       description: The transaction record linked to this conversion
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "cmfw1ijs30004bmnojqu8bwe9"
 *                         userId:
 *                           type: string
 *                           example: "cmer146vw0008bm0ain16nbef"
 *                         vaultId:
 *                           type: string
 *                           example: "cmer14diu000ibm0a5nu7zez0"
 *                         tokenNetworkId:
 *                           type: string
 *                           example: "cmer4ln2j00hpbm3y1m3krww1"
 *                         type:
 *                           type: string
 *                           example: "CONVERT"
 *                         status:
 *                           type: string
 *                           example: "PENDING"
 *                         fromAmount:
 *                           type: string
 *                           example: "1"
 *                         amount:
 *                           type: string
 *                           example: "1.001294380547881077"
 *                         sessionId:
 *                           type: string
 *                           example: "cmfph3jx900206u070bknqrwy"
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-23T04:13:27.844Z"
 *       400:
 *         description: Bad request (invalid input or balance/price error)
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
 *                   example: Bad Request
 *                 message:
 *                   type: string
 *                   example: Insufficient balance
 *       401:
 *         description: Unauthorized (invalid/missing token or user not found)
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
 *                   example: Unauthorized
 *                 message:
 *                   type: string
 *                   example: User not found
 *       404:
 *         description: User vault not found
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
 *                   example: Not Found
 *                 message:
 *                   type: string
 *                   example: User vault not found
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
 *                 error:
 *                   type: string
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 */
export async function initiateCryptoConvertRequest(req, res) {
    try {
        const { userId, sessionId } = req.user; // coming from auth middleware
        const { toTokenId, toNetworkId, amount } = req.body;

        if (!toTokenId || !toNetworkId || !amount) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        if (!userId || !sessionId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (isNaN(amount) || parseFloat(amount) <= 0) {
            return sendError(res, "Invalid conversion amount", "Bad Request", 400);
        }

        // fetch sender user for email/phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true, prosperaId: true },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const fromTokenNetwork = await getPusdTokenNetworkId();
        if (!fromTokenNetwork) {
            return sendError(res, "Invalid from token or network", "Bad Request", 400);
        }

        const toTokenNetwork = await getTokenNetwork(toTokenId, toNetworkId);
        if (!toTokenNetwork) {
            return sendError(res, "Invalid to token or network", "Bad Request", 400);
        }

        if (fromTokenNetwork === toTokenNetwork.id) {
            return sendError(res, "From and To token networks must be different", "Bad Request", 400);
        }

        // 2. Check if user has enough balance
        const userVault = await prisma.userVault.findUnique({
            where: { userId },
            select: { id: true },
        });

        if (!userVault) {
            return sendError(res, "User vault not found", "Not Found", 404);
        }

        // 3. Get wallet inside that vault
        const tokenHolding = await prisma.tokenHoldings.findUnique({
            where: {
                userId
            },
        });

        if (!tokenHolding || tokenHolding.liquidTokens.lt(new Decimal(amount))) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        const pusdUsdValue = await getProsperaTokenprice();
        const convertingTokenValue = await getCryptoExchangeRate(toTokenNetwork.tokenId);

        if (!pusdUsdValue.price || isNaN(pusdUsdValue.price) || pusdUsdValue.price <= 0) {
            return sendError(res, "Invalid PUSD price", "Bad Request", 400);
        }

        if (!convertingTokenValue || isNaN(convertingTokenValue) || convertingTokenValue <= 0) {
            return sendError(res, "Invalid target token price", "Bad Request", 400);
        }

        const usdValue = new Decimal(amount).mul(new Decimal(pusdUsdValue.price));
        const convertedAmount = usdValue.div(new Decimal(convertingTokenValue));

        if (convertedAmount.lte(0) || !convertedAmount.isFinite()) {
            return sendError(res, "Invalid conversion calculation", "Bad Request", 400);
        }

        // 3. Create conversion request
        const conversion = await prisma.cryptoWithdrawalRequest.create({
            data: {
                userId,
                tokenNetworkId: fromTokenNetwork,
                destination: toTokenNetwork.id,
                amount: new Decimal(amount),
                requestType: 'CONVERT',
            },
        });

        const transaction = await createTransaction({
            userId,
            vaultId: userVault.id,
            tokenNetworkId: toTokenNetwork.id,
            type: "CONVERT",
            status: "PENDING",
            fromAmount: new Decimal(amount),
            amount: convertedAmount,
            sessionId: sessionId,
        });

        await prisma.cryptoWithdrawalRequest.update({
            where: {
                id: conversion.id
            },
            data: {
                transactionId: transaction.id
            }
        })

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'CRYPTO_WITHDRAWAL', timezone);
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

        return sendSuccess(res, { conversion, transaction }, "Conversion request initiated", 201);
    } catch (error) {
        console.error(error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

// END crypto conversion request
async function completeFiatWithdrawal({ userId, withdrawal }) {
    // 1. Fetch user's fiat vault
    const fiatVault = await prisma.userFiatVault.findUnique({
        where: { userId },
    });
    if (!fiatVault) throw new Error("Fiat vault not found for the specified user");

    // 2. Fetch user's fiat holding
    const fiatHolding = await prisma.fiatHolding.findUnique({
        where: {
            vaultId_currencyId: {
                vaultId: fiatVault.id,
                currencyId: withdrawal.currencyId,
            },
        },
    });
    if (!fiatHolding || fiatHolding.amount.lt(new Decimal(withdrawal.amount))) {
        throw new Error("Insufficient balance");
    }

    // 3. Fetch active admin bank and its holding for this currency
    const { bank: adminBank, holding: adminHolding } = await getActiveAdminBank(withdrawal.currencyId);

    // 4. Determine which fields to decrement
    const userHoldingUpdate = { amount: { decrement: withdrawal.amount } };
    const adminHoldingUpdate = { amount: { decrement: withdrawal.amount } };

    switch (withdrawal.paymentMethod) {
        case 'BANK_TRANSFER':
            userHoldingUpdate.banktransferHoldings = { decrement: withdrawal.amount };
            adminHoldingUpdate.banktransferHoldings = { decrement: withdrawal.amount };
            break;
        case 'CARD':
            userHoldingUpdate.cardHoldings = { decrement: withdrawal.amount };
            adminHoldingUpdate.cardHoldings = { decrement: withdrawal.amount };
            break;
        case 'APPLE_PAY':
            userHoldingUpdate.applePayHoldings = { decrement: withdrawal.amount };
            adminHoldingUpdate.applePayHoldings = { decrement: withdrawal.amount };
            break;
        default:
            break;
    }

    // 5. Perform transactional updates (atomic)
    await prisma.$transaction(async (tx) => {
        // Update user's fiat holding
        await tx.fiatHolding.update({
            where: {
                vaultId_currencyId: {
                    vaultId: fiatVault.id,
                    currencyId: withdrawal.currencyId,
                },
            },
            data: userHoldingUpdate,
        });

        // Update withdrawal request
        await tx.fiatWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: { status: "COMPLETED" },
        });

        // Update related transaction if exists
        if (withdrawal.transactionId) {
            await tx.fiatTransaction.update({
                where: { id: withdrawal.transactionId },
                data: { status: "COMPLETED" },
            });
        }

        // Update admin bank holding
        await tx.adminFiatHolding.update({
            where: { id: adminHolding.id },
            data: adminHoldingUpdate,
        });
    });

    // Return the updated transaction
    if (withdrawal.transactionId) {
        return prisma.fiatTransaction.findUnique({
            where: { id: withdrawal.transactionId },
        });
    }
    return null;
}


/**
 * @swagger
 * /withdraw/fiat/bank-transfer/request:
 *   post:
 *     summary: Initiate fiat withdrawal via bank transfer
 *     description: >
 *       Creates a fiat withdrawal request for the authenticated user using bank transfer.  
 *       Deducts balance from the user's fiat vault and generates an OTP (sent via email) to confirm the withdrawal.  
 *       Requires sufficient balance and a valid bank account linked to the user.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - transferAmount
 *               - currencyId
 *               - destinationAccountId
 *             properties:
 *               transferAmount:
 *                 type: number
 *                 description: Amount to withdraw
 *                 example: 100.50
 *               currencyId:
 *                 type: string
 *                 description: ID of the fiat currency
 *                 example: "cmc9v7v2d0000bmv6fwo2o3fi"
 *               destinationAccountId:
 *                 type: string
 *                 description: ID of the destination bank account
 *                 example: "bank_123456"
 *     responses:
 *       200:
 *         description: Fiat withdrawal request initiated successfully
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
 *                   example: Fiat withdrawal request initiated
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "wd_12345"
 *                     userId:
 *                       type: string
 *                       example: "user_abc123"
 *                     currencyId:
 *                       type: string
 *                       example: "cmc9v7v2d0000bmv6fwo2o3fi"
 *                     destinationAccountId:
 *                       type: string
 *                       example: "bank_123456"
 *                     amount:
 *                       type: string
 *                       example: "100.50"
 *                     status:
 *                       type: string
 *                       example: "PENDING"
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *       400:
 *         description: Bad Request (missing fields, invalid amount, insufficient balance, or invalid bank account)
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
 *                   example: Insufficient balance
 *                 message:
 *                   type: string
 *                   example: Not enough funds to complete withdrawal
 *       401:
 *         description: Unauthorized (invalid or missing token, user not found)
 *       404:
 *         description: Fiat vault or bank account not found
 *       500:
 *         description: Internal Server Error (e.g., OTP email failure or DB error)
 */
export async function initiateFiatWithdrawalBankTransfer(req, res) {
    try {
        const { userId, sessionId } = req.user; // coming from auth middleware
        const { transferAmount, currencyId, destinationAccountId, bankAccount } = req.body;

        if (!userId || !sessionId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!transferAmount || !currencyId || (!destinationAccountId && !bankAccount)) {
            return sendError(res, "transferAmount, currencyId, and either destinationAccountId or bankAccount are required", "Bad Request", 400);
        }

        const amount = Number(transferAmount);
        if (isNaN(amount) || amount <= 0) {
            return sendError(res, "Invalid transfer amount", "Bad Request", 400);
        }
        if (amount < 0.01) { // example: min transfer amount
            return sendError(res, "Transfer amount must be at least 0.01", "Bad Request", 400);
        }

        const currency = await prisma.supportedCurrency.findUnique({
            where: { id: currencyId },
        });
        if (!currency) {
            return sendError(res, "Invalid currency", "Bad Request", 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true },
        });
        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const fiatVault = await prisma.userFiatVault.findUnique({
            where: {
                userId
            },
        });

        if (!fiatVault) {
            return sendError(res, "Fiat vault not found", "Not Found", 404);
        }

        const fiatHolding = await prisma.fiatHolding.findUnique({
            where: {
                vaultId_currencyId: {
                    vaultId: fiatVault.id,
                    currencyId: currencyId,
                },
            },
        });
        if (!fiatHolding || fiatHolding.amount.lt(new Decimal(transferAmount))) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        let destinationBankMeta = {};

        if (destinationAccountId) {
            // Flow 1: Use saved bank account
            const savedBankAccount = await getBankAccountById(destinationAccountId, userId);
            if (!savedBankAccount) {
                return sendError(res, "Bank account not found", "Bad Request", 400);
            }
            destinationBankMeta = {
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
            // Flow 2: Use raw bank account details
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

            // Save raw details as metadata (not returned to client)
            destinationBankMeta = {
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

        // Create withdrawal request
        const withdrawal = await prisma.fiatWithdrawalRequest.create({
            data: {
                userId,
                currencyId,
                destinationAccountId: destinationAccountId || null,
                amount: new Decimal(amount),
                paymentMethod: "BANK_TRANSFER",
                metadata: destinationBankMeta,
            },
            include: {
                currency: true,
            },
        });

        const transaction = await createFiatTransaction({
            userId: withdrawal.userId,
            vaultId: fiatVault.id,
            type: 'WITHDRAWAL',
            status: 'PENDING',
            amount: withdrawal.amount,
            currencyId,
            paymentMethod: 'BANK_TRANSFER',
            sessionId: sessionId,
            metadata: {
                description: `Fiat withdrawal of ${withdrawal.amount} ${withdrawal.currency.code} via Bank Transfer`,
                ...destinationBankMeta, // stored in txn but filtered in response
            },
        });

        await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: { transactionId: transaction.id },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'FIAT_WITHDRAWAL', timezone);
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'FIAT_WITHDRAWAL',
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
                purpose: 'FIAT_WITHDRAWAL',
            },
        });

        // Safe response (no sensitive bank details)
        const responsePayload = {
            withdrawalId: withdrawal.id,
            transactionId: transaction.id,
            status: transaction.status,
            currency: currency.code,
            amount: withdrawal.amount.toString(),
            method: "Bank Transfer",
            transactionStatus: "Pending",
            estimatedProcessingTime: "1–3 Business Days",
            message: "Withdrawal request initiated. Please verify with OTP.",
        };

        return sendSuccess(res, responsePayload, "Fiat withdrawal request initiated");
    } catch (error) {
        logger.error("Error in initiateFiatWithdrawalBankTransfer:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/verify-email:
 *   post:
 *     summary: Verify email OTP for a fiat withdrawal request
 *     description: >
 *       Verifies the email OTP sent to the user's registered email for a pending fiat withdrawal request.  
 *       MFA must also be verified before the withdrawal request is moved to **AWAITING_ADMIN_APPROVAL**.  
 *       On success, OTP is consumed (deleted) and withdrawal request is updated accordingly.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *               - otp
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the withdrawal request
 *                 example: "cmfl2m5eq0002bmhkwxk7dlzl"
 *               otp:
 *                 type: string
 *                 description: The OTP code sent via email
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email OTP verified successfully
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
 *                   example: Email verified successfully. MFA is still pending.
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalRequestId:
 *                       type: string
 *                       example: "cmfl2m5eq0002bmhkwxk7dlzl"
 *                     mfaVerified:
 *                       type: boolean
 *                       example: false
 *                     receiverUser:
 *                       type: object
 *                       nullable: true
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "user_123"
 *                         name:
 *                           type: string
 *                           example: "John Doe"
 *                         email:
 *                           type: string
 *                           example: "john@example.com"
 *                         prosperaId:
 *                           type: string
 *                           example: "prospera_abc123"
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "txn_123"
 *                         type:
 *                           type: string
 *                           example: "WITHDRAWAL"
 *                         amount:
 *                           type: string
 *                           example: "100.00"
 *       400:
 *         description: Missing fields, already verified, or invalid OTP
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
 *                   example: Invalid OTP
 *                 message:
 *                   type: string
 *                   example: The provided OTP is incorrect
 *       401:
 *         description: Unauthorized (no token or expired OTP)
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
 *                   example: Unauthorized
 *                 message:
 *                   type: string
 *                   example: OTP expired
 *       404:
 *         description: Withdrawal request not found or does not belong to user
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
 *                   example: Not Found
 *                 message:
 *                   type: string
 *                   example: Withdrawal request not found
 *       500:
 *         description: Internal server error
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
 *                   example: Server Error
 *                 message:
 *                   type: string
 *                   example: Something went wrong
 */
export async function verifyFiatWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, otp } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !otp) {
            return sendError(res, "withdrawalRequestId and otp are required", "Missing fields", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        if (withdrawalRequest.emailVerified) {
            return sendError(res, "Email OTP already verified", "Already Verified", 400);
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
                purpose: 'FIAT_WITHDRAWAL',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!record) {
            return sendError(res, "No OTP found for withdrawal", "OTP not found", 401);
        }

        if (new Date(record.expiresAt) < new Date()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, 'OTP expired', 'Unauthorized', 401);
        }

        if (record.code !== otp) {
            return sendError(res, "The provided OTP is incorrect", "Invalid OTP", 400);
        }

        // Mark emailVerified = true
        let updateData = { emailVerified: true };

        // Only move to AWAITING_ADMIN_APPROVAL if BOTH email and MFA verified
        if (withdrawalRequest.mfaVerified) {
            updateData.status = "AWAITING_ADMIN_APPROVAL";
        }

        const updatedWithdrawal = await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: updateData,
        });

        // Response depends on mfa verification status
        let extraData = {};
        let message;

        if (updatedWithdrawal.emailVerified && updatedWithdrawal.mfaVerified) {
            await completeFiatWithdrawal({ userId, withdrawal: updatedWithdrawal });

            const transaction = await prisma.fiatTransaction.findUnique({
                where: { id: updatedWithdrawal.transactionId },
                include: {
                    currency: true
                }
            });

            if (transaction.paymentMethod === "BANK_TRANSFER") {
                if (updatedWithdrawal.destinationAccountId) {
                    // Saved bank account → include formatted version
                    const bankAccount = await getBankAccountById(updatedWithdrawal.destinationAccountId, userId);
                    extraData.bankAccount = bankAccount;
                } else if (updatedWithdrawal.metadata) {
                    // Raw bank account → send metadata as response
                    extraData.bankAccount = updatedWithdrawal.metadata;
                }
            }
            else if (transaction.paymentMethod === "CARD") {
                if (updatedWithdrawal.destinationCardId) {
                    const userCard = await getEncryptedCardById(updatedWithdrawal.destinationCardId, userId);
                    extraData.userCard = userCard;
                } else if (updatedWithdrawal.metadata) {
                    extraData.userCard = updatedWithdrawal.metadata;
                }
            }

            extraData.transaction = transaction;

            message = "Email and MFA both verified. Ready for admin approval.";
        } else {
            message = updatedWithdrawal.mfaVerified
                ? "Email verified successfully. MFA already verified."
                : "Email verified successfully. MFA is still pending.";
        }

        // Consume OTP (delete after success)
        await prisma.userOtp.delete({ where: { id: record.id } });

        return sendSuccess(
            res,
            { withdrawalRequestId, mfaVerified: updatedWithdrawal.mfaVerified, ...extraData },
            message
        );
    } catch (error) {
        console.error(error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/resend-email-otp:
 *   post:
 *     summary: Resend email OTP for fiat withdrawal request
 *     description: Resends a new OTP to the user's registered email for verifying a fiat withdrawal request. OTP is valid for 5 minutes.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 example: cmfl2m5eq0002bmhkwxk7dlzl
 *     responses:
 *       200:
 *         description: OTP resent successfully.
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: "OTP resent successfully"
 *               data: null
 *       400:
 *         description: Bad request (missing fields, email not found).
 *         content:
 *           application/json:
 *             examples:
 *               MissingField:
 *                 summary: Missing withdrawalRequestId
 *                 value:
 *                   success: false
 *                   message: "withdrawalRequestId is required"
 *               MissingEmail:
 *                 summary: User email not found
 *                 value:
 *                   success: false
 *                   message: "User email not found"
 *       401:
 *         description: Unauthorized (user not logged in).
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Unauthorized"
 *       404:
 *         description: Withdrawal request not found.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Withdrawal request not found"
 *       500:
 *         description: Failed to send OTP or server error.
 *         content:
 *           application/json:
 *             examples:
 *               EmailError:
 *                 summary: Failed to send OTP email
 *                 value:
 *                   success: false
 *                   message: "Failed to send OTP email"
 *               ServerError:
 *                 summary: Internal server error
 *                 value:
 *                   success: false
 *                   message: "Internal Server Error"
 */
export async function resendFiatWithdrawalOtp(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;

        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }
        if (!withdrawalRequestId) {
            return sendError(res, "withdrawalRequestId is required", "Bad Request", 400);
        }

        // 1. Fetch withdrawal and user
        const withdrawal = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
            include: {
                user: {
                    select: { id: true, email: true, phoneNumber: true },
                },
            },
        });

        if (!withdrawal || withdrawal.userId !== userId) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        const user = withdrawal.user;
        if (!user?.email) {
            return sendError(res, "User email not found", "Bad Request", 400);
        }

        // 2. Generate new OTP
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 min expiry

        const timezone = getTimezone(req);
        // 3. Send OTP via email
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'FIAT_WITHDRAWAL', timezone);
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        // 4. Update/Insert OTP in DB
        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'FIAT_WITHDRAWAL',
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
                purpose: 'FIAT_WITHDRAWAL',
            },
        });

        return sendSuccess(res, null, "OTP resent successfully");
    } catch (error) {
        logger.error("Error in resendFiatWithdrawalOtp:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/verify-mfa:
 *   post:
 *     summary: Verify MFA for a fiat withdrawal request
 *     description: Verifies the user's MFA code for a specific withdrawal request. Once both Email and MFA are verified, the withdrawal request moves to `AWAITING_ADMIN_APPROVAL`.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *               - mfaCode
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 example: cmfl2m5eq0002bmhkwxk7dlzl
 *               mfaCode:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: MFA verification successful.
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
 *                   example: Email and MFA both verified. Ready for admin approval.
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalRequestId:
 *                       type: string
 *                       example: cmfl2m5eq0002bmhkwxk7dlzl
 *                     mfaVerified:
 *                       type: boolean
 *                       example: true
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       example: null
 *       400:
 *         description: Missing fields or already verified.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "withdrawalRequestId and mfaCode are required"
 *       401:
 *         description: Unauthorized or invalid MFA code.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "MFA code is incorrect"
 *       404:
 *         description: Withdrawal request not found.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Withdrawal request not found"
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Something went wrong"
 */
export async function verifyFiatWithdrawalMfa(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, mfaCode } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !mfaCode) {
            return sendError(res, "withdrawalRequestId and mfaCode are required", "Missing fields", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
        });

        if (!withdrawalRequest || withdrawalRequest.userId !== userId) {
            return sendError(res, "Withdrawal request not found", "Not Found", 404);
        }

        if (withdrawalRequest.mfaVerified) {
            return sendError(res, "MFA already verified", "Already Verified", 400);
        }

        // Fetch user MFA secret
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { mfaSecret: true },
        });

        if (!user || !user.mfaSecret) {
            return sendError(res, "MFA not set up for this user", "MFA Not Enabled", 400);
        }

        // Verify MFA Code using speakeasy
        const verified = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: "base32",
            token: mfaCode,
            window: 1, // allow small time drift
        });

        if (!verified) {
            return sendError(res, "MFA code is incorrect", "Invalid Code", 401);
        }

        // Update MFA verified first
        let updateData = { mfaVerified: true };

        // Only move to AWAITING_ADMIN_APPROVAL if BOTH email and MFA verified
        if (withdrawalRequest.emailVerified) {
            updateData.status = "AWAITING_ADMIN_APPROVAL";
        }

        const updatedWithdrawal = await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: updateData,
        });

        // Response depends on email verification status
        let extraData = {};
        let message;

        if (updatedWithdrawal.emailVerified && updatedWithdrawal.mfaVerified) {
            await completeFiatWithdrawal({ userId, withdrawal: updatedWithdrawal });

            const transaction = await prisma.fiatTransaction.findUnique({
                where: { id: updatedWithdrawal.transactionId },
                include: {
                    currency: true
                }
            });

            if (transaction.paymentMethod === "BANK_TRANSFER") {
                if (updatedWithdrawal.destinationAccountId) {
                    // Saved bank account → include formatted version
                    const bankAccount = await getBankAccountById(updatedWithdrawal.destinationAccountId, userId);
                    extraData.bankAccount = bankAccount;
                } else if (updatedWithdrawal.metadata) {
                    // Raw bank account → send metadata as response
                    extraData.bankAccount = updatedWithdrawal.metadata;
                }
            }
            else if (transaction.paymentMethod === "CARD") {
                if (updatedWithdrawal.destinationCardId) {
                    const userCard = await getEncryptedCardById(updatedWithdrawal.destinationCardId, userId);
                    extraData.userCard = userCard;
                } else if (updatedWithdrawal.metadata) {
                    extraData.userCard = updatedWithdrawal.metadata;
                }
            }

            extraData.transaction = transaction;

            message = "Email and MFA both verified. Ready for admin approval.";
        } else {
            message = updatedWithdrawal.emailVerified
                ? "MFA verified successfully. Email OTP already verified."
                : "MFA verified successfully. Email OTP is still pending.";
        }

        return sendSuccess(
            res,
            { withdrawalRequestId, mfaVerified: updatedWithdrawal.mfaVerified, ...extraData },
            message
        );
    } catch (error) {
        logger.error("Error in verifyFiatWithdrawalMfa:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/request-complete:
 *   post:
 *     summary: Approve a fiat withdrawal request
 *     description: Admin approves a fiat withdrawal request. Deducts the amount from the user's fiat holdings and marks the withdrawal and transaction as COMPLETED.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 example: cmfl2m5eq0002bmhkwxk7dlzl
 *     responses:
 *       200:
 *         description: Fiat withdrawal approved and processed successfully.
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
 *                   example: Fiat withdrawal approved and processed
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: cmfaljjkr0004bmgjm2q7aetg
 *                     vaultId:
 *                       type: string
 *                       example: cmfalbx07000jbmdfn052zy7y
 *                     currencyId:
 *                       type: string
 *                       example: cmel62n1w000005jpibbohe56
 *                     amount:
 *                       type: string
 *                       example: "3995"
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *                       example: 2025-09-12T04:33:54.926Z
 *                     banktransferHoldings:
 *                       type: string
 *                       example: "2995"
 *                     cardHoldings:
 *                       type: string
 *                       example: "1010"
 *                     applePayHoldings:
 *                       type: string
 *                       example: "0"
 *       400:
 *         description: Bad request (invalid state, not verified, insufficient balance, or missing fields).
 *         content:
 *           application/json:
 *             examples:
 *               MissingField:
 *                 summary: Missing withdrawalRequestId
 *                 value:
 *                   success: false
 *                   message: "withdrawalRequestId is required"
 *               InvalidState:
 *                 summary: Withdrawal not in required state
 *                 value:
 *                   success: false
 *                   message: "Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: PENDING"
 *               NotVerified:
 *                 summary: MFA or Email not verified
 *                 value:
 *                   success: false
 *                   message: "MFA not verified"
 *               InsufficientBalance:
 *                 summary: Insufficient balance
 *                 value:
 *                   success: false
 *                   message: "Insufficient balance"
 *       404:
 *         description: Withdrawal request or fiat vault not found.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Withdrawal not found"
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Internal Server Error"
 */
export async function approveFiatWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;
        if (!withdrawalRequestId) {
            return sendError(res, "withdrawalRequestId is required", "Bad Request", 400);
        }

        // 1. Fetch withdrawal
        const withdrawal = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
            include: {
                user: true,
                currency: true,
                bankAccount: true,
            },
        });
        if (!withdrawal) {
            return sendError(res, "Withdrawal not found", "Not Found", 404);
        }

        // Ensure it's ready for admin approval
        if (withdrawal.status !== "AWAITING_ADMIN_APPROVAL") {
            return sendError(
                res,
                `Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: ${withdrawal.status}`,
                "Invalid Request",
                400
            );
        }

        if (!withdrawal.emailVerified) {
            return sendError(res, "Email OTP not verified", "Not Verified", 400);
        }

        if (!withdrawal.mfaVerified) {
            return sendError(res, "MFA not verified", "Not Verified", 400);
        }

        const fiatVault = await prisma.userFiatVault.findUnique({
            where: {
                userId
            },
        });

        if (!fiatVault) {
            return sendError(res, "Fiat vault not found for the specified currency", "Not Found", 404);
        }

        const fiatHolding = await prisma.fiatHolding.findUnique({
            where: {
                vaultId_currencyId: {
                    vaultId: fiatVault.id,
                    currencyId: withdrawal.currencyId,
                },
            },
        });

        if (!fiatHolding || fiatHolding.amount.lt(new Decimal(withdrawal.amount))) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        await prisma.$transaction(async (tx) => {
            // Deduct amount from user's fiat holdings
            await tx.fiatHolding.update({
                where: {
                    vaultId_currencyId: {
                        vaultId: fiatVault.id,
                        currencyId: withdrawal.currencyId,
                    },
                },
                data: {
                    amount: {
                        decrement: withdrawal.amount,
                    },
                },
            });

            // Update withdrawal status to COMPLETED
            await tx.fiatWithdrawalRequest.update({
                where: { id: withdrawalRequestId },
                data: { status: 'COMPLETED' },
            });

            // Update associated transaction status to COMPLETED
            if (withdrawal.transactionId) {
                await tx.fiatTransaction.update({
                    where: { id: withdrawal.transactionId },
                    data: { status: 'COMPLETED' },
                });
            }
        });

        const updatedTranscation = await prisma.fiatTransaction.findUnique({
            where: { id: withdrawal.transactionId },
        });

        return sendSuccess(res, updatedTranscation, "Fiat withdrawal approved and processed");
    } catch (error) {
        logger.error("Error in approveFiatWithdrawalRequest:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/card/request:
 *   post:
 *     summary: Initiate fiat withdrawal via Card
 *     description: Creates a fiat withdrawal request using a linked user card. An OTP will be sent to the user's registered email for verification.  
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - transferAmount
 *               - currencyId
 *               - destinationCardId
 *             properties:
 *               transferAmount:
 *                 type: number
 *                 example: 100.50
 *               currencyId:
 *                 type: string
 *                 example: cmel62n1w000005jpibbohe56
 *               destinationCardId:
 *                 type: string
 *                 example: cmfl2m5eq0002bmhkwxk7dlzl
 *     responses:
 *       200:
 *         description: Fiat withdrawal request initiated successfully.
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: "Fiat withdrawal request initiated"
 *               data:
 *                 id: "cmfla0h5h0000bmgy3yx8qvso"
 *                 userId: "cmetz1xq0000bmyccf0w2j4w"
 *                 currencyId: "cmel62n1w000005jpibbohe56"
 *                 destinationCardId: "cmfl2m5eq0002bmhkwxk7dlzl"
 *                 amount: "100.50"
 *                 status: "PENDING"
 *                 createdAt: "2025-09-15T10:30:00.000Z"
 *       400:
 *         description: Bad request (missing fields, invalid currency, insufficient balance, card not found).
 *         content:
 *           application/json:
 *             examples:
 *               MissingFields:
 *                 summary: Required fields missing
 *                 value:
 *                   success: false
 *                   message: "All fields are required"
 *               InvalidAmount:
 *                 summary: Amount validation failed
 *                 value:
 *                   success: false
 *                   message: "Invalid transfer amount"
 *               InvalidCurrency:
 *                 summary: Unsupported currency
 *                 value:
 *                   success: false
 *                   message: "Invalid currency"
 *               InsufficientBalance:
 *                 summary: User has insufficient balance
 *                 value:
 *                   success: false
 *                   message: "Insufficient balance"
 *               CardNotFound:
 *                 summary: Destination card not found
 *                 value:
 *                   success: false
 *                   message: "User Card not found"
 *       401:
 *         description: Unauthorized (user not logged in).
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Unauthorized"
 *       404:
 *         description: Fiat vault not found.
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Fiat vault not found for the specified currency"
 *       500:
 *         description: Failed to send OTP or server error.
 *         content:
 *           application/json:
 *             examples:
 *               EmailError:
 *                 summary: OTP email sending failed
 *                 value:
 *                   success: false
 *                   message: "Failed to send OTP email"
 *               ServerError:
 *                 summary: Internal server error
 *                 value:
 *                   success: false
 *                   message: "Internal Server Error"
 */
export async function initiateFiatWithdrawalCard(req, res) {
    try {
        const { userId, sessionId } = req.user; // coming from auth middleware
        const { transferAmount, currencyId, destinationCardId, card } = req.body;

        if (!transferAmount || !currencyId || (!destinationCardId && !card)) {
            return sendError(res, "transferAmount, currencyId, and either destinationCardId or card are required", "Bad Request", 400);
        }

        if (!userId || !sessionId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        const amount = Number(transferAmount);
        if (isNaN(amount) || amount <= 0) {
            return sendError(res, "Invalid transfer amount", "Bad Request", 400);
        }
        if (amount < 0.01) {
            return sendError(res, "Transfer amount must be at least 0.01", "Bad Request", 400);
        }

        const currency = await prisma.supportedCurrency.findUnique({ where: { id: currencyId } });
        if (!currency) return sendError(res, "Invalid currency", "Bad Request", 400);

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true },
        });
        if (!user) return sendError(res, "User not found", "Unauthorized", 401);

        const fiatVault = await prisma.userFiatVault.findUnique({ where: { userId } });
        if (!fiatVault) return sendError(res, "Fiat vault not found", "Not Found", 404);

        const fiatHolding = await prisma.fiatHolding.findUnique({
            where: { vaultId_currencyId: { vaultId: fiatVault.id, currencyId } },
        });

        if (!fiatHolding || fiatHolding.amount.lt(new Decimal(transferAmount))) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        let cardMeta = {};

        if (destinationCardId) {
            // Case 1: Existing saved card
            const savedCard = await getDecryptedCard(destinationCardId, userId);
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
                description: `Fiat withdrawal of ${amount} ${currency.code} via saved Card`,
                cardId: savedCard.id,
                cardNumber: savedCard.cardNumber,
                cvv: savedCard.cvv,
                cardHolderName: savedCard.cardHolderName,
                expiryMonth: savedCard.expiryMonth,
                expiryYear: savedCard.expiryYear,
                cardType: savedCard.cardType,
            };
        } else {
            // Case 2: Raw card details
            if (!card) return sendError(res, "If no destinationCardId is provided, card object is required", "Bad Request", 400);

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
                description: `Fiat withdrawal of ${amount} ${currency.code} via Card`,
                cardNumber,
                cvv,
                cardHolderName,
                expiryMonth,
                expiryYear,
                cardType,
            };
        }

        // Create withdrawal request
        const withdrawal = await prisma.fiatWithdrawalRequest.create({
            data: {
                userId,
                currencyId,
                destinationCardId: destinationCardId || null,
                amount: new Decimal(amount),
                paymentMethod: 'CARD',
                metadata: cardMeta,
            },
            include: { currency: true },
        });

        const transaction = await createFiatTransaction({
            userId,
            vaultId: fiatVault.id,
            type: 'WITHDRAWAL',
            status: 'PENDING',
            amount: withdrawal.amount,
            currencyId,
            paymentMethod: 'CARD',
            sessionId: sessionId,
            metadata: cardMeta,
        });

        await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawal.id },
            data: { transactionId: transaction.id },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'FIAT_WITHDRAWAL', timezone);
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'FIAT_WITHDRAWAL',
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
                purpose: 'FIAT_WITHDRAWAL',
            },
        });

        const responsePayload = {
            withdrawalRequestId: withdrawal.id,
            amount: withdrawal.amount.toString(),
            currency: currency.code,
            paymentMethod: withdrawal.paymentMethod,
            transactionStatus: 'Pending',
            estimatedProcessingTime: 'Instant to 1 Business Day',
            message: 'Card withdrawal request initiated. Please verify OTP sent to email.',
        };

        return sendSuccess(res, responsePayload, 'Card withdrawal request initiated');
    } catch (error) {
        logger.error("Error in initiateFiatWithdrawalCard:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /withdraw/fiat/request-cancel:
 *   post:
 *     summary: Cancel a fiat withdrawal request
 *     description: Allows a user to cancel their pending fiat withdrawal request before it is processed.
 *     tags:
 *       - withdraw
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - withdrawalRequestId
 *             properties:
 *               withdrawalRequestId:
 *                 type: string
 *                 description: The ID of the fiat withdrawal request to cancel.
 *                 example: "wd_12345"
 *     responses:
 *       200:
 *         description: Withdrawal request successfully cancelled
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
 *                   example: Withdrawal Request Cancelled
 *                 data:
 *                   type: object
 *                   properties:
 *                     withdrawalId:
 *                       type: string
 *                       example: "wd_12345"
 *                     transaction:
 *                       type: object
 *                       nullable: true
 *                       description: Updated transaction object if associated
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "txn_67890"
 *                         status:
 *                           type: string
 *                           example: CANCELLED
 *       400:
 *         description: Invalid request (missing or incorrect withdrawalId, or withdrawal not in PENDING_VERIFICATION state)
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
 *                   example: "Withdrawal must be in PENDING_VERIFICATION state. Current state: PROCESSING"
 *       403:
 *         description: User unauthorized to cancel this withdrawal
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
 *                   example: "Unauthorized to cancel this withdrawal"
 *       404:
 *         description: Withdrawal request not found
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
 *                   example: "Withdrawal not found"
 *       500:
 *         description: Internal server error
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
 *                   example: "Internal Server Error"
 */
export async function cancelFiatWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId } = req.body;

        if (!withdrawalRequestId) {
            return sendError(res, "withdrawalId is required", "Bad Request", 400);
        }

        const withdrawal = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalRequestId },
            include: {
                user: true,
            },
        });

        if (!withdrawal) {
            return sendError(res, "Withdrawal not found", "Not Found", 404);
        }

        if (withdrawal.userId !== userId) {
            return sendError(res, "Unauthorized to cancel this withdrawal", "Unauthorized", 403);
        }

        // Ensure it's ready for admin approval
        if (withdrawal.status !== "PENDING_VERIFICATION") {
            return sendError(
                res,
                `Withdrawal must be in PENDING_VERIFICATION state. Current state: ${withdrawal.status}`,
                "Invalid Request",
                400
            );
        }

        let transaction;
        await prisma.$transaction(async (tx) => {
            await tx.fiatWithdrawalRequest.update({
                where: { id: withdrawal.id },
                data: {
                    status: "CANCELLED",
                    updatedAt: new Date(),
                },
            });

            if (withdrawal.transactionId) {
                transaction = await tx.fiatTransaction.update({
                    where: { id: withdrawal.transactionId },
                    data: {
                        status: "CANCELLED",
                        updatedAt: new Date(),
                    },
                });
            }
        });

        return sendSuccess(res, { withdrawalId: withdrawal.id, transaction }, "Withdrawal Request Cancelled");
    } catch (error) {
        logger.error("Error in cancelFiatWithdrawalRequest:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

export async function getPurchasePDF(req, res) {
    try {
        // Sample dynamic data (normally comes from DB or request)
        const data = {
            name: "John Doe",
            title: "Purchase Confirmed!",
            subTitle: "Thank you for your purchase.",
            description: "You have successfully purchased 100 PROSPERA tokens.",
            rows: [
                ["Date", "28-09-2025"],
                ["Time", "21:45"],
                ["Network", "Ethereum"],
                ["Token", "PROSPERA"],
                ["Amount", "100"],
                ["Action", "Buy"],
                ["Txhash", { text: "0x123abc...", url: "https://etherscan.io/tx/0x123abc..." }],
                ["Status", "Confirmed"]
            ]
        };

        const pdfBuffer = await generatePurchasePDF(data);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "attachment; filename=purchase.pdf");
        res.send(pdfBuffer);
    } catch (err) {
        console.error("Error generating PDF:", err);
        res.status(500).json({ error: "Failed to generate PDF" });
    }
}















// THIS SECTION IS FOR HANDLING FIAT WITHDRAWALS (BANK TRANSFER/CARD WITHDRAWALS) ONLY
// THIS IS NOT COMPLETE WITHDRAWAL CONTROLLER
// SO DO NOT USE IT















// Fiat Withdrawals - Bank Transfer/Card Withdrawals

// model FiatWithdrawalRequest {
//   id                String      @id @default(cuid())
//   userId            String
//   user              User        @relation(fields: [userId], references: [id])

//   amount            Decimal     @db.Decimal(18, 2)
//   currencyId        String
//   currency          SupportedCurrency @relation(fields: [currencyId], references: [id])

//   bankAccountId     String?
//   bankAccount       UserBankAccount @relation(fields: [bankAccountId], references: [id])

//   cardId            String?
//   card              UserCard   @relation(fields: [cardId], references: [id])

//   status            WithdrawalStatus          @default(PENDING_VERIFICATION)

//   emailVerified     Boolean                   @default(false)
//   mfaVerified       Boolean                   @default(false)

//   createdAt         DateTime                  @default(now())
//   updatedAt         DateTime                  @updatedAt

//   @@map("fiat_withdrawal_requests")
// }

export async function initiateFiatWithdrawalBankTransfer(req, res) {
    try {
        const { userId } = req.user; // coming from auth middleware
        const { amount, currencyId, destinationAccountId } = req.body;
        if (!amount || !currencyId || !destinationAccountId) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        if (isNaN(amount) || parseFloat(amount) <= 0) {
            return sendError(res, "Invalid withdrawal amount", "Bad Request", 400);
        }

        const currency = await prisma.currency.findUnique({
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
        const userFiatHoldings = await prisma.userFiatHolding.findUnique({
            where: {
                userId_currencyId: {
                    userId,
                    currencyId,
                },
            },
        });

        if (!userFiatHoldings || userFiatHoldings.amount.lt(amount)) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        const bankAccount = await getBankAccountById(destinationAccountId, userId);
        if (!bankAccount) {
            return sendError(res, "Bank account not found", "Bad Request", 400);
        }

        // 3. Create withdrawal request
        const withdrawal = await prisma.fiatWithdrawalRequest.create({
            data: {
                userId,
                currencyId,
                bankAccountId: bankAccount.id,
                amount: new Decimal(amount),
            },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'FIAT_WITHDRAWAL');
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

        return sendSuccess(res, withdrawal, "Fiat withdrawal request initiated");
    } catch (error) {
        logger.error("Error in initiateFiatWithdrawalBankTransfer:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

export async function initiateFiatWithdrawalCard(req, res) {
    try {
        const { userId } = req.user; // coming from auth middleware
        const { amount, currencyId, cardId } = req.body;
        if (!amount || !currencyId || !cardId) {
            return sendError(res, "All fields are required", "Bad Request", 400);
        }

        if (isNaN(amount) || parseFloat(amount) <= 0) {
            return sendError(res, "Invalid withdrawal amount", "Bad Request", 400);
        }

        const currency = await prisma.currency.findUnique({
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
        const userFiatHoldings = await prisma.userFiatHolding.findUnique({
            where: {
                userId_currencyId: {
                    userId,
                    currencyId,
                },
            },
        });

        if (!userFiatHoldings || userFiatHoldings.amount.lt(amount)) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        const userCard = await getDecryptedCard(cardId, userId);
        if (!userCard) {
            return sendError(res, "Bank account not found", "Bad Request", 400);
        }

        // 3. Create withdrawal request
        const withdrawal = await prisma.fiatWithdrawalRequest.create({
            data: {
                userId,
                currencyId,
                cardId: userCard.id,
                amount: new Decimal(amount),
            },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'FIAT_WITHDRAWAL');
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

        return sendSuccess(res, withdrawal, "Fiat withdrawal request initiated");
    } catch (error) {
        logger.error("Error in initiateFiatWithdrawalBankTransfer:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

export async function verifyFiatWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalRequestId, otp } = req.body;

        if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

        if (!withdrawalRequestId || !otp) {
            return sendError(res, "Missing fields", "withdrawalRequestId and otp are required", 400);
        }

        // Fetch withdrawal request
        const withdrawalRequest = await prisma.fiatWithdrawalRequest.findUnique({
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
                purpose: 'FIAT_WITHDRAWAL',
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
        const updatedWithdrawal = await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawalRequestId },
            data: { emailVerified: true },
        });

        // Consume OTP (delete after success)
        await prisma.userOtp.delete({ where: { id: record.id } });

        // Response depends on mfa verification status
        const message = updatedWithdrawal.mfaVerified
            ? "Email verified successfully. MFA already verified."
            : "Email verified successfully. MFA is still pending.";

        return sendSuccess(res, { withdrawalRequestId, mfaVerified: updatedWithdrawal.mfaVerified }, message);
    } catch (error) {
        console.error(error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

export async function approveFiatWithdrawalRequest(req, res) {
    try {
        const { userId } = req.user;
        const { withdrawalId } = req.body;
        if (!withdrawalId) {
            return sendError(res, "withdrawalId is required", "Bad Request", 400);
        }

        // 1. Fetch withdrawal
        const withdrawal = await prisma.fiatWithdrawalRequest.findUnique({
            where: { id: withdrawalId },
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
                "Invalid Request",
                `Withdrawal must be in AWAITING_ADMIN_APPROVAL state. Current state: ${withdrawal.status}`,
                400
            );
        }

        if (!withdrawal.emailVerified) {
            return sendError(res, "Not Verified", "Email OTP not verified", 400);
        }

        if (!withdrawal.mfaVerified) {
            return sendError(res, "Not Verified", "MFA not verified", 400);
        }

        // Here you'd integrate with your payment processor to actually send the money
        // For this example, we'll skip that step

        const userFiatHoldings = await prisma.userFiatHolding.findUnique({
            where: {
                userId_currencyId: {
                    userId: withdrawal.userId,
                    currencyId: withdrawal.currencyId,
                },
            },
        });
        if (!userFiatHoldings || userFiatHoldings.amount.lt(withdrawal.amount)) {
            return sendError(res, "Insufficient balance", "Bad Request", 400);
        }

        // Deduct amount from user's fiat holdings
        await prisma.userFiatHolding.update({
            where: {
                userId_currencyId: {
                    userId: withdrawal.userId,
                    currencyId: withdrawal.currencyId,
                },
            },
            data: {
                amount: {
                    decrement: withdrawal.amount,
                },
            },
        });

        // Add transaction record
        await createFiatTransaction({
            userId: withdrawal.userId,
            type: 'WITHDRAWAL',
            amount: withdrawal.amount,
            currencyId: withdrawal.currencyId,
            status: 'COMPLETED',
            referenceId: withdrawal.id,
            description: `Fiat withdrawal of ${withdrawal.amount} ${withdrawal.currency.code} via ${withdrawal.bankAccount ? 'Bank Transfer' : 'Card'}`,
        });

        // 3. Update withdrawal status = COMPLETED
        const updated = await prisma.fiatWithdrawalRequest.update({
            where: { id: withdrawalId },
            data: {
                status: "COMPLETED",
            },
        });

        return sendSuccess(res, updated, "Fiat withdrawal approved and processed");
    } catch (error) {
        logger.error("Error in approveFiatWithdrawalRequest:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}
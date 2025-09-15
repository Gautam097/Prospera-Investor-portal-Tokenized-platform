-- CreateTable
CREATE TABLE "fiat_withdrawal_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "destinationAccountId" TEXT,
    "destinationCardId" TEXT,
    "transactionId" TEXT,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiat_withdrawal_requests_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_destinationAccountId_fkey" FOREIGN KEY ("destinationAccountId") REFERENCES "user_bank_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_destinationCardId_fkey" FOREIGN KEY ("destinationCardId") REFERENCES "user_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "fiat_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

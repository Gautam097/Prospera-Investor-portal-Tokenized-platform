-- CreateEnum
CREATE TYPE "FiatTransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'PURCHASE', 'REFUND');

-- CreateEnum
CREATE TYPE "FiatTransactionStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FiatPaymentMethod" AS ENUM ('CARD', 'BANK_TRANSFER', 'UPI', 'WALLET');

-- CreateEnum
CREATE TYPE "TokenPurchaseStatus" AS ENUM ('PENDING', 'COMPLETED');

-- CreateTable
CREATE TABLE "fiat_transactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FiatTransactionType" NOT NULL,
    "status" "FiatTransactionStatus" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "paymentMethod" "FiatPaymentMethod" NOT NULL,
    "referenceId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiat_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_purchases" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenNetworkId" TEXT NOT NULL,
    "amountToken" DECIMAL(36,18) NOT NULL,
    "tokenPrice" DECIMAL(18,6) NOT NULL,
    "totalCost" DECIMAL(18,2) NOT NULL,
    "fiatTransactionId" TEXT,
    "cryptoTransactionId" TEXT,
    "status" "TokenPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "token_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fiat_transactions_userId_idx" ON "fiat_transactions"("userId");

-- CreateIndex
CREATE INDEX "token_purchases_userId_idx" ON "token_purchases"("userId");

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_tokenNetworkId_fkey" FOREIGN KEY ("tokenNetworkId") REFERENCES "token_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_fiatTransactionId_fkey" FOREIGN KEY ("fiatTransactionId") REFERENCES "fiat_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_cryptoTransactionId_fkey" FOREIGN KEY ("cryptoTransactionId") REFERENCES "crypto_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

/*
  Warnings:

  - A unique constraint covering the columns `[transactionId]` on the table `CryptoWithdrawalRequest` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "CryptoWithdrawalRequest" ADD COLUMN     "transactionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CryptoWithdrawalRequest_transactionId_key" ON "CryptoWithdrawalRequest"("transactionId");

-- AddForeignKey
ALTER TABLE "CryptoWithdrawalRequest" ADD CONSTRAINT "CryptoWithdrawalRequest_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "crypto_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

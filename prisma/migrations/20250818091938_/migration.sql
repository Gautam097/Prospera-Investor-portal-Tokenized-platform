/*
  Warnings:

  - You are about to drop the column `accountNumber` on the `user_bank_accounts` table. All the data in the column will be lost.
  - You are about to drop the column `iban` on the `user_bank_accounts` table. All the data in the column will be lost.
  - You are about to drop the column `routingNumber` on the `user_bank_accounts` table. All the data in the column will be lost.
  - You are about to drop the column `swiftCode` on the `user_bank_accounts` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[accountHash]` on the table `user_bank_accounts` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `encryptedAccountNumber` to the `user_bank_accounts` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hashedRoutingNumber` to the `user_bank_accounts` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "MicroDepositStatus" AS ENUM ('PENDING', 'SENT', 'VERIFIED', 'FAILED', 'EXPIRED', 'CANCELLED');

-- DropIndex
DROP INDEX "user_bank_accounts_userId_accountType_idx";

-- AlterTable
ALTER TABLE "user_bank_accounts" DROP COLUMN "accountNumber",
DROP COLUMN "iban",
DROP COLUMN "routingNumber",
DROP COLUMN "swiftCode",
ADD COLUMN     "accountHash" TEXT,
ADD COLUMN     "encryptedAccountNumber" TEXT NOT NULL,
ADD COLUMN     "encryptedIban" TEXT,
ADD COLUMN     "encryptedSwiftCode" TEXT,
ADD COLUMN     "hashedRoutingNumber" TEXT NOT NULL,
ADD COLUMN     "keyVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "microDepositAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "microDepositExpiresAt" TIMESTAMP(3),
ADD COLUMN     "microDepositStatus" "MicroDepositStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "micro_deposits" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount1" DECIMAL(3,2) NOT NULL,
    "amount2" DECIMAL(3,2) NOT NULL,
    "status" "MicroDepositStatus" NOT NULL DEFAULT 'SENT',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "micro_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "micro_deposits_accountId_idx" ON "micro_deposits"("accountId");

-- CreateIndex
CREATE INDEX "micro_deposits_status_idx" ON "micro_deposits"("status");

-- CreateIndex
CREATE INDEX "micro_deposits_expiresAt_idx" ON "micro_deposits"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_bank_accounts_accountHash_key" ON "user_bank_accounts"("accountHash");

-- CreateIndex
CREATE INDEX "user_bank_accounts_hashedRoutingNumber_idx" ON "user_bank_accounts"("hashedRoutingNumber");

-- CreateIndex
CREATE INDEX "user_bank_accounts_accountHash_idx" ON "user_bank_accounts"("accountHash");

-- CreateIndex
CREATE INDEX "user_bank_accounts_keyVersion_idx" ON "user_bank_accounts"("keyVersion");

-- AddForeignKey
ALTER TABLE "micro_deposits" ADD CONSTRAINT "micro_deposits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "micro_deposits" ADD CONSTRAINT "micro_deposits_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "user_bank_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

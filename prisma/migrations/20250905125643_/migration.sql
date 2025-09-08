/*
  Warnings:

  - You are about to drop the column `user_id` on the `fiat_holdings` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[vault_id,currency_id]` on the table `fiat_holdings` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `vault_id` to the `fiat_holdings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `vaultId` to the `fiat_transactions` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
ALTER TYPE "FiatPaymentMethod" ADD VALUE 'APPLE_PAY';

-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'FIAT_WITHDRAWAL';

-- DropForeignKey
ALTER TABLE "CryptoWithdrawalRequest" DROP CONSTRAINT "CryptoWithdrawalRequest_userId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationSetting" DROP CONSTRAINT "NotificationSetting_userId_fkey";

-- DropForeignKey
ALTER TABLE "crypto_transactions" DROP CONSTRAINT "crypto_transactions_userId_fkey";

-- DropForeignKey
ALTER TABLE "crypto_transactions" DROP CONSTRAINT "crypto_transactions_vaultId_fkey";

-- DropForeignKey
ALTER TABLE "currency_prices" DROP CONSTRAINT "currency_prices_currencyId_fkey";

-- DropForeignKey
ALTER TABLE "fiat_holdings" DROP CONSTRAINT "fiat_holdings_user_id_fkey";

-- DropForeignKey
ALTER TABLE "fiat_transactions" DROP CONSTRAINT "fiat_transactions_userId_fkey";

-- DropForeignKey
ALTER TABLE "token_networks" DROP CONSTRAINT "token_networks_networkId_fkey";

-- DropForeignKey
ALTER TABLE "token_networks" DROP CONSTRAINT "token_networks_tokenId_fkey";

-- DropForeignKey
ALTER TABLE "token_prices" DROP CONSTRAINT "token_prices_tokenId_fkey";

-- DropForeignKey
ALTER TABLE "token_purchases" DROP CONSTRAINT "token_purchases_userId_fkey";

-- DropIndex
DROP INDEX "fiat_holdings_user_id_currency_id_key";

-- AlterTable
ALTER TABLE "fiat_holdings" DROP COLUMN "user_id",
ADD COLUMN     "applePayHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "banktransferHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "cardHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "vault_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "fiat_transactions" ADD COLUMN     "vaultId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "user_bank_accounts" ADD COLUMN     "nostroBankAccountNumber" TEXT;

-- CreateTable
CREATE TABLE "user_fiat_vaults" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_fiat_vaults_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_fiat_vaults_userId_key" ON "user_fiat_vaults"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "fiat_holdings_vault_id_currency_id_key" ON "fiat_holdings"("vault_id", "currency_id");

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "supported_networks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_prices" ADD CONSTRAINT "token_prices_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_prices" ADD CONSTRAINT "currency_prices_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_fiat_vaults" ADD CONSTRAINT "user_fiat_vaults_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "user_fiat_vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_vaultId_fkey" FOREIGN KEY ("vaultId") REFERENCES "UserVault"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoWithdrawalRequest" ADD CONSTRAINT "CryptoWithdrawalRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_vaultId_fkey" FOREIGN KEY ("vaultId") REFERENCES "user_fiat_vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationSetting" ADD CONSTRAINT "NotificationSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

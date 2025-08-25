/*
  Warnings:

  - You are about to drop the column `user_id` on the `wallet` table. All the data in the column will be lost.
  - Added the required column `address` to the `wallet` table without a default value. This is not possible if the table is not empty.
  - Added the required column `token_network_id` to the `wallet` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userVaultId` to the `wallet` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "VaultStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING', 'ERROR');

-- CreateEnum
CREATE TYPE "WalletStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING', 'ERROR');

-- DropForeignKey
ALTER TABLE "crypto_holdings" DROP CONSTRAINT "crypto_holdings_wallet_id_fkey";

-- DropForeignKey
ALTER TABLE "fiat_holdings" DROP CONSTRAINT "fiat_holdings_wallet_id_fkey";

-- DropForeignKey
ALTER TABLE "wallet" DROP CONSTRAINT "wallet_user_id_fkey";

-- DropIndex
DROP INDEX "token_prices_tokenId_quoteCurrencyId_key";

-- DropIndex
DROP INDEX "wallet_user_id_key";

-- AlterTable
ALTER TABLE "wallet" DROP COLUMN "user_id",
ADD COLUMN     "address" TEXT NOT NULL,
ADD COLUMN     "amount" DECIMAL(18,8) NOT NULL DEFAULT 0,
ADD COLUMN     "status" "WalletStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "token_network_id" TEXT NOT NULL,
ADD COLUMN     "userVaultId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "token_networks" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "fireblocksAssetId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "token_networks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserVault" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fireblocksId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "autoFuel" BOOLEAN NOT NULL DEFAULT true,
    "hiddenOnUI" BOOLEAN NOT NULL DEFAULT false,
    "status" "VaultStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserVault_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "token_networks_tokenId_networkId_key" ON "token_networks"("tokenId", "networkId");

-- CreateIndex
CREATE UNIQUE INDEX "UserVault_userId_key" ON "UserVault"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserVault_fireblocksId_key" ON "UserVault"("fireblocksId");

-- CreateIndex
CREATE INDEX "token_prices_tokenId_quoteCurrencyId_timestamp_idx" ON "token_prices"("tokenId", "quoteCurrencyId", "timestamp");

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "supported_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserVault" ADD CONSTRAINT "UserVault_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_userVaultId_fkey" FOREIGN KEY ("userVaultId") REFERENCES "UserVault"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_token_network_id_fkey" FOREIGN KEY ("token_network_id") REFERENCES "token_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

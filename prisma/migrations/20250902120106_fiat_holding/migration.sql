/*
  Warnings:

  - You are about to drop the column `wallet_id` on the `fiat_holdings` table. All the data in the column will be lost.
  - You are about to drop the `_FiatHoldingToWallet` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[user_id,currency_id]` on the table `fiat_holdings` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `user_id` to the `fiat_holdings` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "_FiatHoldingToWallet" DROP CONSTRAINT "_FiatHoldingToWallet_A_fkey";

-- DropForeignKey
ALTER TABLE "_FiatHoldingToWallet" DROP CONSTRAINT "_FiatHoldingToWallet_B_fkey";

-- DropIndex
DROP INDEX "fiat_holdings_wallet_id_currency_id_key";

-- AlterTable
ALTER TABLE "fiat_holdings" DROP COLUMN "wallet_id",
ADD COLUMN     "user_id" TEXT NOT NULL;

-- DropTable
DROP TABLE "_FiatHoldingToWallet";

-- CreateIndex
CREATE UNIQUE INDEX "fiat_holdings_user_id_currency_id_key" ON "fiat_holdings"("user_id", "currency_id");

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

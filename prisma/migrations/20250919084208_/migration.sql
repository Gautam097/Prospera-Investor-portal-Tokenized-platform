/*
  Warnings:

  - You are about to drop the column `currentlogin` on the `UserSession` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "UserSession" DROP COLUMN "currentlogin";

-- AlterTable
ALTER TABLE "crypto_transactions" ADD COLUMN     "fromAmount" DECIMAL(36,18);

-- AlterTable
ALTER TABLE "fiat_transactions" ADD COLUMN     "fromAmount" DECIMAL(36,18);

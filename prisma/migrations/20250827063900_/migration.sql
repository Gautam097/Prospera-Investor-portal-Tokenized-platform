/*
  Warnings:

  - You are about to drop the column `fee` on the `CryptoWithdrawalRequest` table. All the data in the column will be lost.
  - You are about to drop the column `txHash` on the `CryptoWithdrawalRequest` table. All the data in the column will be lost.

*/
-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'CRYPTO_WITHDRAWAL';

-- AlterTable
ALTER TABLE "CryptoWithdrawalRequest" DROP COLUMN "fee",
DROP COLUMN "txHash";

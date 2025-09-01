-- CreateEnum
CREATE TYPE "WithdrawalRequestType" AS ENUM ('TRANSFER', 'WITHDRAW', 'CONVERT');

-- AlterTable
ALTER TABLE "CryptoWithdrawalRequest" ADD COLUMN     "requestType" "WithdrawalRequestType" NOT NULL DEFAULT 'WITHDRAW';

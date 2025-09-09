-- AlterEnum
ALTER TYPE "FiatTransactionStatus" ADD VALUE 'PROCESSING';

-- AlterTable
ALTER TABLE "user_bank_accounts" ADD COLUMN     "seonSecurityScore" INTEGER;

-- AlterTable
ALTER TABLE "user_cards" ADD COLUMN     "seonSecurityScore" INTEGER;

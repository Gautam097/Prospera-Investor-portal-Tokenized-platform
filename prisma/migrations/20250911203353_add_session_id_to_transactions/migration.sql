-- AlterTable
ALTER TABLE "crypto_transactions" ADD COLUMN     "sessionId" TEXT;

-- AlterTable
ALTER TABLE "fiat_transactions" ADD COLUMN     "sessionId" TEXT;

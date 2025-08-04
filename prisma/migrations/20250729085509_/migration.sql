-- AlterTable
ALTER TABLE "token_prices" ALTER COLUMN "tokenSymbol" DROP NOT NULL,
ALTER COLUMN "currency" DROP NOT NULL;

/*
  Warnings:

  - You are about to drop the column `tokenSymbol` on the `token_prices` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[tokenId,currency]` on the table `token_prices` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `tokenId` to the `token_prices` table without a default value. This is not possible if the table is not empty.
  - Made the column `currency` on table `token_prices` required. This step will fail if there are existing NULL values in that column.

*/
-- DropIndex
DROP INDEX "token_prices_tokenSymbol_currency_key";

-- AlterTable
ALTER TABLE "token_prices" DROP COLUMN "tokenSymbol",
ADD COLUMN     "tokenId" TEXT NOT NULL,
ALTER COLUMN "currency" SET NOT NULL;

-- CreateTable
CREATE TABLE "currency_prices" (
    "id" TEXT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "referenceCurrency" TEXT NOT NULL,
    "price" DECIMAL(18,8) NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "currency_prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "currency_prices_currencyId_referenceCurrency_key" ON "currency_prices"("currencyId", "referenceCurrency");

-- CreateIndex
CREATE UNIQUE INDEX "token_prices_tokenId_currency_key" ON "token_prices"("tokenId", "currency");

-- AddForeignKey
ALTER TABLE "token_prices" ADD CONSTRAINT "token_prices_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_prices" ADD CONSTRAINT "currency_prices_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

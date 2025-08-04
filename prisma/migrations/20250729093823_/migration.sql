/*
  Warnings:

  - You are about to drop the column `referenceCurrency` on the `currency_prices` table. All the data in the column will be lost.
  - You are about to drop the column `currency` on the `token_prices` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[currencyId,referenceCurrencyId]` on the table `currency_prices` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[tokenId,quoteCurrencyId]` on the table `token_prices` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `referenceCurrencyId` to the `currency_prices` table without a default value. This is not possible if the table is not empty.
  - Added the required column `quoteCurrencyId` to the `token_prices` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "currency_prices_currencyId_referenceCurrency_key";

-- DropIndex
DROP INDEX "token_prices_tokenId_currency_key";

-- AlterTable
ALTER TABLE "currency_prices" DROP COLUMN "referenceCurrency",
ADD COLUMN     "referenceCurrencyId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "token_prices" DROP COLUMN "currency",
ADD COLUMN     "quoteCurrencyId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "currency_prices_currencyId_referenceCurrencyId_key" ON "currency_prices"("currencyId", "referenceCurrencyId");

-- CreateIndex
CREATE UNIQUE INDEX "token_prices_tokenId_quoteCurrencyId_key" ON "token_prices"("tokenId", "quoteCurrencyId");

-- AddForeignKey
ALTER TABLE "token_prices" ADD CONSTRAINT "token_prices_quoteCurrencyId_fkey" FOREIGN KEY ("quoteCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_prices" ADD CONSTRAINT "currency_prices_referenceCurrencyId_fkey" FOREIGN KEY ("referenceCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

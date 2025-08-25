/*
  Warnings:

  - A unique constraint covering the columns `[tokenId,quoteCurrencyId]` on the table `token_prices` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "token_prices_tokenId_quoteCurrencyId_key" ON "token_prices"("tokenId", "quoteCurrencyId");

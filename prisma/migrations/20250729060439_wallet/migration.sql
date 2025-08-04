-- AlterTable
ALTER TABLE "users" ADD COLUMN     "preferredCurrencyId" TEXT;

-- CreateTable
CREATE TABLE "supported_tokens" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "supported_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supported_currencies" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "supported_currencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_prices" (
    "id" TEXT NOT NULL,
    "tokenSymbol" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "price" DECIMAL(18,8) NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_holdings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "liquid_tokens" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "staked_tokens" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "last_updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crypto_holdings" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "token_id" TEXT NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crypto_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiat_holdings" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "currency_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fiat_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supported_tokens_symbol_key" ON "supported_tokens"("symbol");

-- CreateIndex
CREATE UNIQUE INDEX "supported_currencies_code_key" ON "supported_currencies"("code");

-- CreateIndex
CREATE UNIQUE INDEX "token_prices_tokenSymbol_currency_key" ON "token_prices"("tokenSymbol", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "token_holdings_user_id_key" ON "token_holdings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_user_id_key" ON "wallet"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "crypto_holdings_wallet_id_token_id_key" ON "crypto_holdings"("wallet_id", "token_id");

-- CreateIndex
CREATE UNIQUE INDEX "fiat_holdings_wallet_id_currency_id_key" ON "fiat_holdings"("wallet_id", "currency_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_preferredCurrencyId_fkey" FOREIGN KEY ("preferredCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_holdings" ADD CONSTRAINT "token_holdings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_holdings" ADD CONSTRAINT "crypto_holdings_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_holdings" ADD CONSTRAINT "crypto_holdings_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "supported_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

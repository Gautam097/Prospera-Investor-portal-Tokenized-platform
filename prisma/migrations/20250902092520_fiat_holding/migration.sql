-- CreateTable
CREATE TABLE "_FiatHoldingToWallet" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_FiatHoldingToWallet_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_FiatHoldingToWallet_B_index" ON "_FiatHoldingToWallet"("B");

-- AddForeignKey
ALTER TABLE "_FiatHoldingToWallet" ADD CONSTRAINT "_FiatHoldingToWallet_A_fkey" FOREIGN KEY ("A") REFERENCES "fiat_holdings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FiatHoldingToWallet" ADD CONSTRAINT "_FiatHoldingToWallet_B_fkey" FOREIGN KEY ("B") REFERENCES "wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

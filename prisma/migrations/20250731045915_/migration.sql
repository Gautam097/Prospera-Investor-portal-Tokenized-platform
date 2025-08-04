-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "depositAddress" TEXT,
ADD COLUMN     "network" TEXT,
ADD COLUMN     "txHash" TEXT;

-- CreateTable
CREATE TABLE "supported_networks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fireblocksAssetSuffix" TEXT NOT NULL,
    "logoUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "supported_networks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_TokenNetworks" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TokenNetworks_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "supported_networks_code_key" ON "supported_networks"("code");

-- CreateIndex
CREATE INDEX "_TokenNetworks_B_index" ON "_TokenNetworks"("B");

-- AddForeignKey
ALTER TABLE "_TokenNetworks" ADD CONSTRAINT "_TokenNetworks_A_fkey" FOREIGN KEY ("A") REFERENCES "supported_networks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TokenNetworks" ADD CONSTRAINT "_TokenNetworks_B_fkey" FOREIGN KEY ("B") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

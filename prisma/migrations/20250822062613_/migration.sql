/*
  Warnings:

  - A unique constraint covering the columns `[userVaultId,token_network_id]` on the table `wallet` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "wallet_userVaultId_token_network_id_key" ON "wallet"("userVaultId", "token_network_id");

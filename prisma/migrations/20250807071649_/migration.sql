/*
  Warnings:

  - A unique constraint covering the columns `[fireblocksTransactionId]` on the table `transactions` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "fireblocksTransactionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "transactions_fireblocksTransactionId_key" ON "transactions"("fireblocksTransactionId");

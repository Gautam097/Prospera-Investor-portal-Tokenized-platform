/*
  Warnings:

  - You are about to drop the column `TransactionInfo` on the `transactions` table. All the data in the column will be lost.
  - Added the required column `transactionInfo` to the `transactions` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "TransactionInfo",
ADD COLUMN     "transactionInfo" JSONB NOT NULL;

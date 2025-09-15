/*
  Warnings:

  - You are about to drop the column `sessionId` on the `crypto_transactions` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "crypto_transactions" DROP COLUMN "sessionId";

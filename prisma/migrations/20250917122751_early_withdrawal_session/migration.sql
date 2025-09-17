/*
  Warnings:

  - A unique constraint covering the columns `[userId,stakeId]` on the table `EarlyWithdrawalSession` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "EarlyWithdrawalSession_userId_stakeId_key" ON "EarlyWithdrawalSession"("userId", "stakeId");

/*
  Warnings:

  - A unique constraint covering the columns `[stakeId]` on the table `staking` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `currentProgress` to the `staking` table without a default value. This is not possible if the table is not empty.
  - Added the required column `currentValue` to the `staking` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stakeId` to the `staking` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "staking" ADD COLUMN     "currentProgress" DECIMAL(10,3) NOT NULL,
ADD COLUMN     "currentValue" DECIMAL(10,3) NOT NULL,
ADD COLUMN     "stakeId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "staking_stakeId_key" ON "staking"("stakeId");

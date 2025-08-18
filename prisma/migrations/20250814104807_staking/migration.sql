/*
  Warnings:

  - You are about to alter the column `amountToStake` on the `staking` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,3)`.
  - You are about to alter the column `estAPY` on the `staking` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,3)`.
  - You are about to alter the column `estimatedInterests` on the `staking` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,3)`.

*/
-- AlterTable
ALTER TABLE "staking" ALTER COLUMN "amountToStake" SET DATA TYPE DECIMAL(10,3),
ALTER COLUMN "estAPY" SET DATA TYPE DECIMAL(10,3),
ALTER COLUMN "estimatedInterests" SET DATA TYPE DECIMAL(10,3);

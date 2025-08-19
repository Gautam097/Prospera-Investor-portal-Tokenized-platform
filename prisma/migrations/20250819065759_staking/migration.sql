/*
  Warnings:

  - You are about to drop the column `currentProgress` on the `staking` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "staking" DROP COLUMN "currentProgress";

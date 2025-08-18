-- CreateEnum
CREATE TYPE "LockUpPeriod" AS ENUM ('THREE_MONTHS', 'SIX_MONTHS', 'TWELVE_MONTHS');

-- CreateEnum
CREATE TYPE "RewardClaimingType" AS ENUM ('MANUAL', 'DIRECTLY_TO_ACCOUNT');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'PENDING');

-- CreateTable
CREATE TABLE "staking" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assetName" TEXT NOT NULL,
    "lockUpPeriod" "LockUpPeriod" NOT NULL,
    "amountToStake" DECIMAL(65,30) NOT NULL,
    "rewardClaiming" "RewardClaimingType" NOT NULL,
    "stakeStartDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stakeEndDate" TIMESTAMP(3) NOT NULL,
    "redemptionDate" TIMESTAMP(3),
    "interestPeriod" TEXT,
    "estAPY" DECIMAL(65,30) NOT NULL,
    "estimatedInterests" DECIMAL(65,30) NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staking_userId_idx" ON "staking"("userId");

-- AddForeignKey
ALTER TABLE "staking" ADD CONSTRAINT "staking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

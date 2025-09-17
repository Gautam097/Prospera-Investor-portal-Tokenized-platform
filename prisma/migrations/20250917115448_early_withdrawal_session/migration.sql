-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'EARLY_WITHDRAWAL';

-- CreateTable
CREATE TABLE "EarlyWithdrawalSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stakeId" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EarlyWithdrawalSession_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "EarlyWithdrawalSession" ADD CONSTRAINT "EarlyWithdrawalSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EarlyWithdrawalSession" ADD CONSTRAINT "EarlyWithdrawalSession_stakeId_fkey" FOREIGN KEY ("stakeId") REFERENCES "staking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

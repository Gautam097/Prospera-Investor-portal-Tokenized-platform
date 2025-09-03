/*
  Warnings:

  - You are about to drop the `CryptoWithdrawal` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "CryptoWithdrawal" DROP CONSTRAINT "CryptoWithdrawal_userId_fkey";

-- DropTable
DROP TABLE "CryptoWithdrawal";

-- CreateTable
CREATE TABLE "CryptoWithdrawalRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(36,18) NOT NULL,
    "token_network_id" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "txHash" TEXT,
    "fee" DECIMAL(36,18),
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CryptoWithdrawalRequest_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "CryptoWithdrawalRequest" ADD CONSTRAINT "CryptoWithdrawalRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "UserVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'KYC_VERIFIED', 'KYB_VERIFIED', 'KYC_AND_KYB_VERIFIED');

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "kycStartedAt" TIMESTAMP(3),
ADD COLUMN     "sumsubApplicantId" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "verficationStatus" "UserVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';

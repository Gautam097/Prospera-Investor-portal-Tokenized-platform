/*
  Warnings:

  - You are about to drop the column `mfaSetupCompleted` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `otp` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `otpExpires` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `otpVerified` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `securityQuestionsVerified` on the `PendingUserRegistration` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "RegistrationStep" AS ENUM ('INITIATED', 'OTP_VERIFIED', 'SECURITY_QUESTIONS_VERIFIED', 'MFA_SETUP_COMPLETED');

-- AlterTable
ALTER TABLE "PendingUserRegistration" DROP COLUMN "mfaSetupCompleted",
DROP COLUMN "otp",
DROP COLUMN "otpExpires",
DROP COLUMN "otpVerified",
DROP COLUMN "securityQuestionsVerified",
ADD COLUMN     "currentStep" "RegistrationStep" NOT NULL DEFAULT 'INITIATED';

-- CreateTable
CREATE TABLE "LoginSession" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "otpVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoginSession_email_idx" ON "LoginSession"("email");

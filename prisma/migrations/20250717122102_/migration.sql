/*
  Warnings:

  - A unique constraint covering the columns `[email,phoneNumber,purpose]` on the table `UserOtp` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "UserOtp_email_code_purpose_key";

-- DropIndex
DROP INDEX "UserOtp_email_purpose_idx";

-- CreateIndex
CREATE INDEX "UserOtp_email_phoneNumber_purpose_idx" ON "UserOtp"("email", "phoneNumber", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "UserOtp_email_phoneNumber_purpose_key" ON "UserOtp"("email", "phoneNumber", "purpose");

/*
  Warnings:

  - You are about to drop the column `isActive` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `lastLogin` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `refreshToken` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `refreshTokenExp` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `role` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - Added the required column `otp` to the `PendingUserRegistration` table without a default value. This is not possible if the table is not empty.
  - Added the required column `otpExpires` to the `PendingUserRegistration` table without a default value. This is not possible if the table is not empty.
  - Made the column `name` on table `PendingUserRegistration` required. This step will fail if there are existing NULL values in that column.
  - Made the column `phoneNumber` on table `PendingUserRegistration` required. This step will fail if there are existing NULL values in that column.
  - Made the column `dob` on table `PendingUserRegistration` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "PendingUserRegistration" DROP COLUMN "isActive",
DROP COLUMN "lastLogin",
DROP COLUMN "refreshToken",
DROP COLUMN "refreshTokenExp",
DROP COLUMN "role",
ADD COLUMN     "mfaSecret" TEXT,
ADD COLUMN     "otp" TEXT NOT NULL,
ADD COLUMN     "otpExpires" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "name" SET NOT NULL,
ALTER COLUMN "phoneNumber" SET NOT NULL,
ALTER COLUMN "dob" SET NOT NULL,
ADD CONSTRAINT "PendingUserRegistration_pkey" PRIMARY KEY ("email");

-- DropIndex
DROP INDEX "PendingUserRegistration_email_key";

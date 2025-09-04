/*
  Warnings:

  - Made the column `dob` on table `PendingUserRegistration` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "PendingUserRegistration" ALTER COLUMN "dob" SET NOT NULL;

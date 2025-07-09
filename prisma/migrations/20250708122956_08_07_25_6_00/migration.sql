/*
  Warnings:

  - You are about to drop the column `username` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `username` on the `users` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "PendingUserRegistration_username_key";

-- DropIndex
DROP INDEX "users_username_key";

-- AlterTable
ALTER TABLE "PendingUserRegistration" DROP COLUMN "username";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "username";

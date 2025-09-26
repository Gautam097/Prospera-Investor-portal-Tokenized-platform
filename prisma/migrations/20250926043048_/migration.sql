/*
  Warnings:

  - A unique constraint covering the columns `[username]` on the table `PendingUserRegistration` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[username]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "PendingUserRegistration" ADD COLUMN     "username" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "username" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PendingUserRegistration_username_key" ON "PendingUserRegistration"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

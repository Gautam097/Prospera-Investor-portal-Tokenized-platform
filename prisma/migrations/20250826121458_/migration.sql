/*
  Warnings:

  - A unique constraint covering the columns `[prosperaId]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "prosperaId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_prosperaId_key" ON "users"("prosperaId");

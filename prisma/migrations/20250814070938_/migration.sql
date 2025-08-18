/*
  Warnings:

  - You are about to drop the column `city` on the `PendingUserRegistration` table. All the data in the column will be lost.
  - You are about to drop the column `city` on the `user_profiles` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "PendingUserRegistration" DROP COLUMN "city",
ADD COLUMN     "country" TEXT;

-- AlterTable
ALTER TABLE "user_profiles" DROP COLUMN "city",
ADD COLUMN     "country" TEXT;

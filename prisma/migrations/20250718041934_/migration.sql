/*
  Warnings:

  - You are about to drop the column `name` on the `user_profiles` table. All the data in the column will be lost.
  - You are about to drop the column `phoneNumber` on the `user_profiles` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "user_profiles" DROP COLUMN "name",
DROP COLUMN "phoneNumber";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "name" TEXT,
ADD COLUMN     "phoneNumber" TEXT;

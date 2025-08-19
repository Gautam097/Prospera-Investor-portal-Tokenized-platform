/*
  Warnings:

  - The values [PENDING] on the enum `Status` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "Status_new" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'WITHDRAW');
ALTER TABLE "staking" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "staking" ALTER COLUMN "status" TYPE "Status_new" USING ("status"::text::"Status_new");
ALTER TYPE "Status" RENAME TO "Status_old";
ALTER TYPE "Status_new" RENAME TO "Status";
DROP TYPE "Status_old";
ALTER TABLE "staking" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- AlterTable
ALTER TABLE "staking" ADD COLUMN     "accruedInterest" DECIMAL(10,3) NOT NULL DEFAULT 0;

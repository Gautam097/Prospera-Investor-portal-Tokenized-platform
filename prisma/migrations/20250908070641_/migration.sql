/*
  Warnings:

  - The values [SUCCESS] on the enum `FiatTransactionStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "FiatTransactionStatus_new" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
ALTER TABLE "fiat_transactions" ALTER COLUMN "status" TYPE "FiatTransactionStatus_new" USING ("status"::text::"FiatTransactionStatus_new");
ALTER TYPE "FiatTransactionStatus" RENAME TO "FiatTransactionStatus_old";
ALTER TYPE "FiatTransactionStatus_new" RENAME TO "FiatTransactionStatus";
DROP TYPE "FiatTransactionStatus_old";
COMMIT;

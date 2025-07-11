/*
  Warnings:

  - The values [BELOW_50000,BETWEEN_50000_100000,BETWEEN_100000_250000,ABOVE_250000] on the enum `AnnualIncome` will be removed. If these variants are still used in the database, this will fail.
  - The values [EMPLOYED,SELF_EMPLOYED,UNEMPLOYED,STUDENT] on the enum `EmploymentStatus` will be removed. If these variants are still used in the database, this will fail.
  - The values [BELOW_10000,BETWEEN_10000_50000,BETWEEN_50000_100000,ABOVE_100000] on the enum `ExpectedInvestedVolume` will be removed. If these variants are still used in the database, this will fail.
  - The values [BELOW_100000,BETWEEN_100000_500000,BETWEEN_500000_1000000,ABOVE_1000000] on the enum `NetWorth` will be removed. If these variants are still used in the database, this will fail.
  - The values [SALARY,SAVINGS,INVESTMENTS] on the enum `SourceOfFunds` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "AnnualIncome_new" AS ENUM ('BETWEEN_250K_500K', 'BETWEEN_500K_1M', 'BETWEEN_1M_5M', 'ABOVE_5M');
ALTER TABLE "onboarding_questionnaires" ALTER COLUMN "annualIncome" TYPE "AnnualIncome_new" USING ("annualIncome"::text::"AnnualIncome_new");
ALTER TYPE "AnnualIncome" RENAME TO "AnnualIncome_old";
ALTER TYPE "AnnualIncome_new" RENAME TO "AnnualIncome";
DROP TYPE "AnnualIncome_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "EmploymentStatus_new" AS ENUM ('BUSINESS_OWNER', 'SENIOR_EXECUTIVE', 'PROFESSIONAL', 'INVESTOR', 'RETIRED', 'TRUST_BENEFICIARY', 'FAMILY_OFFICE_REPRESENTATIVE', 'OTHER');
ALTER TABLE "onboarding_questionnaires" ALTER COLUMN "employmentStatus" TYPE "EmploymentStatus_new" USING ("employmentStatus"::text::"EmploymentStatus_new");
ALTER TYPE "EmploymentStatus" RENAME TO "EmploymentStatus_old";
ALTER TYPE "EmploymentStatus_new" RENAME TO "EmploymentStatus";
DROP TYPE "EmploymentStatus_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "ExpectedInvestedVolume_new" AS ENUM ('BETWEEN_100K_250K', 'BETWEEN_250K_500K', 'BETWEEN_500K_1M', 'ABOVE_1M');
ALTER TABLE "onboarding_questionnaires" ALTER COLUMN "expectedInvestedVolume" TYPE "ExpectedInvestedVolume_new" USING ("expectedInvestedVolume"::text::"ExpectedInvestedVolume_new");
ALTER TYPE "ExpectedInvestedVolume" RENAME TO "ExpectedInvestedVolume_old";
ALTER TYPE "ExpectedInvestedVolume_new" RENAME TO "ExpectedInvestedVolume";
DROP TYPE "ExpectedInvestedVolume_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "NetWorth_new" AS ENUM ('BETWEEN_1M_5M', 'BETWEEN_5M_10M', 'BETWEEN_10M_25M', 'ABOVE_25M');
ALTER TABLE "onboarding_questionnaires" ALTER COLUMN "netWorth" TYPE "NetWorth_new" USING ("netWorth"::text::"NetWorth_new");
ALTER TYPE "NetWorth" RENAME TO "NetWorth_old";
ALTER TYPE "NetWorth_new" RENAME TO "NetWorth";
DROP TYPE "NetWorth_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "SourceOfFunds_new" AS ENUM ('BUSINESS_INCOME', 'SALE_OF_ASSETS', 'INVESTMENT_RETURNS', 'REAL_ESTATE_SALE', 'INHERITANCE', 'PRIVATE_EQUITY_EXIT', 'CRYPTO_LIQUIDITY_EVENT', 'OTHER');
ALTER TABLE "onboarding_questionnaires" ALTER COLUMN "sourceOfFunds" TYPE "SourceOfFunds_new" USING ("sourceOfFunds"::text::"SourceOfFunds_new");
ALTER TYPE "SourceOfFunds" RENAME TO "SourceOfFunds_old";
ALTER TYPE "SourceOfFunds_new" RENAME TO "SourceOfFunds";
DROP TYPE "SourceOfFunds_old";
COMMIT;

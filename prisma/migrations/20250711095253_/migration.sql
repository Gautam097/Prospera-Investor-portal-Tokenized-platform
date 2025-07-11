/*
  Warnings:

  - Changed the type of `employmentStatus` on the `onboarding_questionnaires` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `annualIncome` on the `onboarding_questionnaires` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `netWorth` on the `onboarding_questionnaires` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `expectedInvestedVolume` on the `onboarding_questionnaires` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `sourceOfFunds` on the `onboarding_questionnaires` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "AnnualIncome" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "NetWorth" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "ExpectedInvestedVolume" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "SourceOfFunds" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- AlterTable
ALTER TABLE "onboarding_questionnaires" DROP COLUMN "employmentStatus",
ADD COLUMN     "employmentStatus" "EmploymentStatus" NOT NULL,
DROP COLUMN "annualIncome",
ADD COLUMN     "annualIncome" "AnnualIncome" NOT NULL,
DROP COLUMN "netWorth",
ADD COLUMN     "netWorth" "NetWorth" NOT NULL,
DROP COLUMN "expectedInvestedVolume",
ADD COLUMN     "expectedInvestedVolume" "ExpectedInvestedVolume" NOT NULL,
DROP COLUMN "sourceOfFunds",
ADD COLUMN     "sourceOfFunds" "SourceOfFunds" NOT NULL;

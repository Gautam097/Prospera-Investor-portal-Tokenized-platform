-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "InvestorType" AS ENUM ('RETAIL_INVESTOR', 'ACCELERATE_INVESTOR');

-- AlterTable
ALTER TABLE "PendingUserRegistration" ADD COLUMN     "investorType" "InvestorType" NOT NULL DEFAULT 'RETAIL_INVESTOR',
ADD COLUMN     "userType" "UserType" NOT NULL DEFAULT 'INDIVIDUAL';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "investorType" "InvestorType" NOT NULL DEFAULT 'RETAIL_INVESTOR',
ADD COLUMN     "userType" "UserType" NOT NULL DEFAULT 'INDIVIDUAL';

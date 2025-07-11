-- CreateEnum
CREATE TYPE "RiskTolerance" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- AlterEnum
ALTER TYPE "RegistrationStep" ADD VALUE 'ONBOARDING_QUESTIONNAIRE_COMPLETED';

-- CreateTable
CREATE TABLE "onboarding_questionnaires" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "employmentStatus" TEXT NOT NULL,
    "annualIncome" TEXT NOT NULL,
    "netWorth" TEXT NOT NULL,
    "expectedInvestedVolume" TEXT NOT NULL,
    "sourceOfFunds" TEXT NOT NULL,
    "proofOfFundBankStatementUrl" TEXT,
    "proofOfFundInvestmentStatementUrl" TEXT,
    "riskTolerance" "RiskTolerance" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "onboarding_questionnaires_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "onboarding_questionnaires_userId_key" ON "onboarding_questionnaires"("userId");

-- AddForeignKey
ALTER TABLE "onboarding_questionnaires" ADD CONSTRAINT "onboarding_questionnaires_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

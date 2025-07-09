-- AlterTable
ALTER TABLE "PendingUserRegistration" ADD COLUMN     "mfaSetupCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "otpVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "securityQuestions" JSONB,
ADD COLUMN     "securityQuestionsVerified" BOOLEAN NOT NULL DEFAULT false;

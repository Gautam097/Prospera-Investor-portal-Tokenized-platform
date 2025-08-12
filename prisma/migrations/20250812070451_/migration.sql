-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OtpPurpose" ADD VALUE 'REGISTER_EMAIL';
ALTER TYPE "OtpPurpose" ADD VALUE 'REGISTER_PHONE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RegistrationStep" ADD VALUE 'EMAIL_OTP_VERIFIED';
ALTER TYPE "RegistrationStep" ADD VALUE 'PHONE_OTP_VERIFIED';

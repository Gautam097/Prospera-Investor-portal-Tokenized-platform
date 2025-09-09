-- AlterTable
ALTER TABLE "user_bank_accounts" ADD COLUMN     "isNostroAccount" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "nostroAccountNumber" TEXT,
ADD COLUMN     "nostroBankAddress" TEXT,
ADD COLUMN     "nostroBankCountry" TEXT,
ADD COLUMN     "nostroBankName" TEXT,
ADD COLUMN     "nostroBankswiftCode" TEXT,
ADD COLUMN     "nostroBankswiftFee" TEXT;

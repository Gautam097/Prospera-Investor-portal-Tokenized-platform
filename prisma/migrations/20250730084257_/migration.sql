/*
  Warnings:

  - You are about to drop the column `initiatedBy` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `notes` on the `transactions` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_user_id_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_wallet_id_fkey";

-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "initiatedBy",
DROP COLUMN "notes",
ADD COLUMN     "accountNumber" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "beneficiaryAddress" TEXT,
ADD COLUMN     "beneficiaryName" TEXT,
ADD COLUMN     "correspondentBankName" TEXT,
ADD COLUMN     "isNostro" BOOLEAN DEFAULT false,
ADD COLUMN     "nostroAccountNumber" TEXT,
ADD COLUMN     "nostroBankAccount" TEXT,
ADD COLUMN     "nostroBankCountry" TEXT,
ADD COLUMN     "nostroSwiftCode" TEXT,
ADD COLUMN     "swiftCode" TEXT,
ADD COLUMN     "swiftFee" DECIMAL(18,2);

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

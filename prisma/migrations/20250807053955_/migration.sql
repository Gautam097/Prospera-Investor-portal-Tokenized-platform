/*
  Warnings:

  - You are about to drop the column `accountNumber` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `bankName` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `beneficiaryAddress` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `beneficiaryName` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `correspondentBankName` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `currencySymbol` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `depositAddress` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `isNostro` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `network` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `nostroAccountNumber` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `nostroBankAccount` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `nostroBankCountry` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `nostroSwiftCode` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `swiftCode` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `swiftFee` on the `transactions` table. All the data in the column will be lost.
  - You are about to drop the column `txHash` on the `transactions` table. All the data in the column will be lost.
  - Added the required column `TransactionInfo` to the `transactions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `securityflag` to the `transactions` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "TransactionSecurityFlag" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "accountNumber",
DROP COLUMN "bankName",
DROP COLUMN "beneficiaryAddress",
DROP COLUMN "beneficiaryName",
DROP COLUMN "correspondentBankName",
DROP COLUMN "currencySymbol",
DROP COLUMN "depositAddress",
DROP COLUMN "isNostro",
DROP COLUMN "network",
DROP COLUMN "nostroAccountNumber",
DROP COLUMN "nostroBankAccount",
DROP COLUMN "nostroBankCountry",
DROP COLUMN "nostroSwiftCode",
DROP COLUMN "swiftCode",
DROP COLUMN "swiftFee",
DROP COLUMN "txHash",
ADD COLUMN     "TransactionInfo" JSONB NOT NULL,
ADD COLUMN     "currency_id" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "fee" DECIMAL(18,8),
ADD COLUMN     "initiatedBy" TEXT,
ADD COLUMN     "isCustomToken" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "network_id" TEXT,
ADD COLUMN     "parent_tx_id" TEXT,
ADD COLUMN     "securityflag" "TransactionSecurityFlag" NOT NULL;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_network_id_fkey" FOREIGN KEY ("network_id") REFERENCES "supported_networks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "supported_currencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_parent_tx_id_fkey" FOREIGN KEY ("parent_tx_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

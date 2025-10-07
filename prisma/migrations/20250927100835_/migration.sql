-- AlterTable
ALTER TABLE "fiat_withdrawal_requests" ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "paymentMethod" "FiatPaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER';

-- AlterTable
ALTER TABLE "NotificationSetting" ADD COLUMN     "marketPrice" TEXT NOT NULL DEFAULT 'on',
ADD COLUMN     "portfolioSummary" TEXT NOT NULL DEFAULT 'on',
ADD COLUMN     "receiveInvestment" TEXT NOT NULL DEFAULT 'on',
ADD COLUMN     "receiveSecurity" TEXT NOT NULL DEFAULT 'on',
ADD COLUMN     "receiveTransaction" TEXT NOT NULL DEFAULT 'on';

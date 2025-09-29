-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'ADMIN_USER_ACTION';

-- AlterTable
ALTER TABLE "LoginSession" ADD COLUMN     "userAction" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Bank" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "headquarters" TEXT NOT NULL,
    "branchName" TEXT NOT NULL,
    "swiftCode" TEXT,
    "address" TEXT,
    "openingHours" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bank_swiftCode_key" ON "Bank"("swiftCode");

-- CreateIndex
CREATE UNIQUE INDEX "Bank_email_key" ON "Bank"("email");

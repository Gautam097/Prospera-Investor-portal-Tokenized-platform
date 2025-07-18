-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'FORGOT_PASSWORD';

-- CreateTable
CREATE TABLE "password_change_request" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "newPassword" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_change_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "password_change_request_userId_idx" ON "password_change_request"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "password_change_request_userId_key" ON "password_change_request"("userId");

/*
  Warnings:

  - You are about to drop the `security_questions` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "security_questions" DROP CONSTRAINT "security_questions_userId_fkey";

-- DropTable
DROP TABLE "security_questions";

-- CreateTable
CREATE TABLE "user_security_questions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,

    CONSTRAINT "user_security_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_security_questions_userId_idx" ON "user_security_questions"("userId");

-- AddForeignKey
ALTER TABLE "user_security_questions" ADD CONSTRAINT "user_security_questions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

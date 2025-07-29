/*
  Warnings:

  - A unique constraint covering the columns `[code]` on the table `supported_tokens` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `code` to the `supported_tokens` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "supported_tokens_symbol_key";

-- AlterTable
ALTER TABLE "supported_tokens" ADD COLUMN     "code" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "supported_tokens_code_key" ON "supported_tokens"("code");

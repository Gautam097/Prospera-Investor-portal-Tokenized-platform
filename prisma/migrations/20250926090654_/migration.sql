-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPEND', 'REVIEW', 'REJECTED', 'FREEZE');

-- AlterTable
ALTER TABLE "PendingUserRegistration" ADD COLUMN     "userStatus" "UserStatus" DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "userStatus" "UserStatus" DEFAULT 'ACTIVE';

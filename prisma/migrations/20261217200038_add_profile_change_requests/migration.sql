-- CreateEnum
CREATE TYPE "SensitiveProfileField" AS ENUM ('NAME', 'EMAIL', 'BIRTH_DATE', 'PHONE', 'CPF');

-- CreateEnum
CREATE TYPE "ProfileChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "profile_change_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "field" "SensitiveProfileField" NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "status" "ProfileChangeStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profile_change_requests_userId_status_expiresAt_idx" ON "profile_change_requests"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "profile_change_requests_userId_field_status_idx" ON "profile_change_requests"("userId", "field", "status");

-- AddForeignKey
ALTER TABLE "profile_change_requests" ADD CONSTRAINT "profile_change_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Waiver Approvals (#605, slice 3 of #550): withdrawal, revocation, and the end by scope loss or System close. Additive only: three
-- enum values on "WaiverApprovalStatus", one new enum, four nullable columns on "WaiverApproval", an index and a key. It writes no row
-- and rewrites none, so it can't raise on existing data, and on an empty database it changes nothing. No existing row has ended, so
-- every existing row keeps its status and has null end columns. The new values aren't used here: ALTER TYPE ... ADD VALUE can't be
-- used in the transaction that adds it, and nothing in this migration needs to.
-- The partial unique indexes of #603 name PENDING and APPROVED only, so a WITHDRAWN, REVOKED or ENDED row frees its System and Control
-- for a fresh request, as intended.

-- AlterEnum
ALTER TYPE "WaiverApprovalStatus" ADD VALUE 'WITHDRAWN';
ALTER TYPE "WaiverApprovalStatus" ADD VALUE 'REVOKED';
ALTER TYPE "WaiverApprovalStatus" ADD VALUE 'ENDED';

-- CreateEnum
CREATE TYPE "WaiverApprovalEndCause" AS ENUM ('SCOPE_LOSS', 'SYSTEM_CLOSED');

-- AlterTable
ALTER TABLE "WaiverApproval" ADD COLUMN     "endedAt" TIMESTAMP(3),
ADD COLUMN     "endedById" TEXT,
ADD COLUMN     "endReason" TEXT,
ADD COLUMN     "endCause" "WaiverApprovalEndCause";

-- CreateIndex
CREATE INDEX "WaiverApproval_endedById_idx" ON "WaiverApproval"("endedById");

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

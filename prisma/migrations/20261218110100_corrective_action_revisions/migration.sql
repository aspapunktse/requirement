-- Corrective Action revisions and their evidence references (#588, slice 3 of #547). Additive only: a new enum, two new tables, their
-- indexes and keys. It adds no column to an existing table and writes no row, so it can't raise on existing data, and on an empty
-- database it changes nothing. It uses none of the enum values the previous migration added.

-- CreateEnum
CREATE TYPE "CorrectiveActionDecision" AS ENUM ('VERIFIED', 'RETURNED');

-- CreateTable
CREATE TABLE "CorrectiveActionRevision" (
    "id" TEXT NOT NULL,
    "correctiveActionId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "CorrectiveActionDecision",
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,

    CONSTRAINT "CorrectiveActionRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectiveActionEvidenceReference" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "CorrectiveActionEvidenceReference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CorrectiveActionRevision_submittedById_idx" ON "CorrectiveActionRevision"("submittedById");

-- CreateIndex
CREATE INDEX "CorrectiveActionRevision_decidedById_idx" ON "CorrectiveActionRevision"("decidedById");

-- CreateIndex
CREATE UNIQUE INDEX "CorrectiveActionRevision_correctiveActionId_number_key" ON "CorrectiveActionRevision"("correctiveActionId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CorrectiveActionEvidenceReference_revisionId_position_key" ON "CorrectiveActionEvidenceReference"("revisionId", "position");

-- AddForeignKey
ALTER TABLE "CorrectiveActionRevision" ADD CONSTRAINT "CorrectiveActionRevision_correctiveActionId_fkey" FOREIGN KEY ("correctiveActionId") REFERENCES "CorrectiveAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveActionRevision" ADD CONSTRAINT "CorrectiveActionRevision_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveActionRevision" ADD CONSTRAINT "CorrectiveActionRevision_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveActionEvidenceReference" ADD CONSTRAINT "CorrectiveActionEvidenceReference_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "CorrectiveActionRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

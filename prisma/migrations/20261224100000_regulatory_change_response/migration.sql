-- Regulatory Change, slice 2 (#631): the Framework version that answers a change, and two history kinds. Additive only.

-- The new values are not used in this migration, so they don't need one of their own.
-- AlterEnum
ALTER TYPE "RegulatoryChangeHistoryKind" ADD VALUE 'VERSION_LINKED';
ALTER TYPE "RegulatoryChangeHistoryKind" ADD VALUE 'CLOSED';

-- AlterTable
ALTER TABLE "RegulatoryChange" ADD COLUMN "answeringFrameworkId" TEXT;

-- CreateIndex
CREATE INDEX "RegulatoryChange_answeringFrameworkId_idx" ON "RegulatoryChange"("answeringFrameworkId");

-- AddForeignKey
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_answeringFrameworkId_fkey" FOREIGN KEY ("answeringFrameworkId") REFERENCES "Framework"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written check: only a change that Applies has an answering version, and it is never the change's own Framework.
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_answer_check" CHECK ("answeringFrameworkId" IS NULL OR ("status" = 'APPLIES' AND "answeringFrameworkId" <> "frameworkId"));

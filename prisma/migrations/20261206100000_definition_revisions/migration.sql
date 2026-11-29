-- Definition history (#46): the earlier text of a Control's definition and of a Published Framework's Requirement, one row per edit.
-- A new enum and two new tables; no existing row or column changes, so nothing can fail on existing data.

-- CreateEnum
CREATE TYPE "DefinitionChangeKind" AS ENUM ('SUBSTANTIVE', 'COSMETIC');

-- CreateTable
CREATE TABLE "RequirementRevision" (
    "id" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "kind" "DefinitionChangeKind" NOT NULL,
    "previous" JSONB NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT,

    CONSTRAINT "RequirementRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ControlRevision" (
    "id" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "kind" "DefinitionChangeKind" NOT NULL,
    "previous" JSONB NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT,

    CONSTRAINT "ControlRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RequirementRevision_requirementId_changedAt_idx" ON "RequirementRevision"("requirementId", "changedAt");

-- CreateIndex
CREATE INDEX "RequirementRevision_changedById_idx" ON "RequirementRevision"("changedById");

-- CreateIndex
CREATE INDEX "ControlRevision_controlId_changedAt_idx" ON "ControlRevision"("controlId", "changedAt");

-- CreateIndex
CREATE INDEX "ControlRevision_changedById_idx" ON "ControlRevision"("changedById");

-- AddForeignKey
ALTER TABLE "RequirementRevision" ADD CONSTRAINT "RequirementRevision_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequirementRevision" ADD CONSTRAINT "RequirementRevision_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ControlRevision" ADD CONSTRAINT "ControlRevision_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ControlRevision" ADD CONSTRAINT "ControlRevision_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

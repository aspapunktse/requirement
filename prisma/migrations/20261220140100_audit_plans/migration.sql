-- Audit Plans (#638): new enums and three new tables; no existing row is changed. The ChangeEventAction value is added in the
-- migration before this one (an enum value can't be used in the migration that adds it).

-- CreateEnum
CREATE TYPE "AuditPlanStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "AuditPlanEntryKind" AS ENUM ('SYSTEM', 'BOUNDARY', 'CONTROL');

-- CreateTable
CREATE TABLE "AuditPlan" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" "AuditPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "capacity" INTEGER NOT NULL DEFAULT 8,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "submittedById" TEXT,
    "returnedAt" TIMESTAMP(3),
    "returnedById" TEXT,
    "returnReason" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,

    CONSTRAINT "AuditPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditPlanEntry" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "kind" "AuditPlanEntryKind" NOT NULL,
    "systemId" TEXT,
    "boundaryId" TEXT,
    "controlId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "frozen" JSONB,
    "internalAuditId" TEXT,
    "auditLinkedAt" TIMESTAMP(3),
    "auditLinkedById" TEXT,

    CONSTRAINT "AuditPlanEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditPlanOverride" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "rank" INTEGER,
    "reason" TEXT NOT NULL,
    "scoreRank" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditPlanOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditPlan_createdById_idx" ON "AuditPlan"("createdById");

-- CreateIndex
CREATE INDEX "AuditPlan_submittedById_idx" ON "AuditPlan"("submittedById");

-- CreateIndex
CREATE INDEX "AuditPlan_returnedById_idx" ON "AuditPlan"("returnedById");

-- CreateIndex
CREATE INDEX "AuditPlan_approvedById_idx" ON "AuditPlan"("approvedById");

-- CreateIndex
CREATE UNIQUE INDEX "AuditPlan_year_revision_key" ON "AuditPlan"("year", "revision");

-- CreateIndex
CREATE INDEX "AuditPlanEntry_systemId_idx" ON "AuditPlanEntry"("systemId");

-- CreateIndex
CREATE INDEX "AuditPlanEntry_boundaryId_idx" ON "AuditPlanEntry"("boundaryId");

-- CreateIndex
CREATE INDEX "AuditPlanEntry_controlId_idx" ON "AuditPlanEntry"("controlId");

-- CreateIndex
CREATE INDEX "AuditPlanEntry_internalAuditId_idx" ON "AuditPlanEntry"("internalAuditId");

-- CreateIndex
CREATE INDEX "AuditPlanEntry_auditLinkedById_idx" ON "AuditPlanEntry"("auditLinkedById");

-- CreateIndex
CREATE UNIQUE INDEX "AuditPlanEntry_planId_systemId_key" ON "AuditPlanEntry"("planId", "systemId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditPlanEntry_planId_boundaryId_key" ON "AuditPlanEntry"("planId", "boundaryId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditPlanEntry_planId_controlId_key" ON "AuditPlanEntry"("planId", "controlId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditPlanEntry_planId_internalAuditId_key" ON "AuditPlanEntry"("planId", "internalAuditId");

-- CreateIndex
CREATE INDEX "AuditPlanOverride_entryId_createdAt_idx" ON "AuditPlanOverride"("entryId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditPlanOverride_createdById_idx" ON "AuditPlanOverride"("createdById");

-- AddForeignKey
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_returnedById_fkey" FOREIGN KEY ("returnedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AuditPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "ComplianceBoundary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_internalAuditId_fkey" FOREIGN KEY ("internalAuditId") REFERENCES "InternalAudit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_auditLinkedById_fkey" FOREIGN KEY ("auditLinkedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanOverride" ADD CONSTRAINT "AuditPlanOverride_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "AuditPlanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditPlanOverride" ADD CONSTRAINT "AuditPlanOverride_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written constraints below: `prisma migrate diff` ignores CHECK constraints and partial indexes, so keep them in any later
-- migration that rebuilds these tables.

-- An entry names exactly one subject, the one its kind says.
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_one_subject_check" CHECK (
  ("kind" = 'SYSTEM' AND "systemId" IS NOT NULL AND "boundaryId" IS NULL AND "controlId" IS NULL)
  OR ("kind" = 'BOUNDARY' AND "boundaryId" IS NOT NULL AND "systemId" IS NULL AND "controlId" IS NULL)
  OR ("kind" = 'CONTROL' AND "controlId" IS NOT NULL AND "systemId" IS NULL AND "boundaryId" IS NULL)
);

ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_year_check" CHECK ("year" BETWEEN 2000 AND 2100);
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_revision_check" CHECK ("revision" >= 1);
ALTER TABLE "AuditPlan" ADD CONSTRAINT "AuditPlan_capacity_check" CHECK ("capacity" BETWEEN 1 AND 200);
ALTER TABLE "AuditPlanOverride" ADD CONSTRAINT "AuditPlanOverride_rank_check" CHECK ("rank" IS NULL OR "rank" >= 1);

-- At most one open revision (DRAFT, SUBMITTED or RETURNED) and at most one APPROVED revision per year: what makes a double "new
-- revision" and a double approval unable to add a second.
CREATE UNIQUE INDEX "AuditPlan_year_open_key" ON "AuditPlan"("year") WHERE "status" IN ('DRAFT', 'SUBMITTED', 'RETURNED');
CREATE UNIQUE INDEX "AuditPlan_year_approved_key" ON "AuditPlan"("year") WHERE "status" = 'APPROVED';

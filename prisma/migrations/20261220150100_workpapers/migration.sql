-- Workpapers (#639): two enums and two new tables; no existing row is changed. The ChangeEventAction value is added in the migration before this one.

-- CreateEnum
CREATE TYPE "WorkpaperStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'RETURNED', 'SIGNED_OFF');
-- CreateEnum
CREATE TYPE "WorkpaperDecision" AS ENUM ('SIGNED_OFF', 'RETURNED');
-- CreateTable
CREATE TABLE "Workpaper" (
    "id" TEXT NOT NULL,
    "internalAuditId" TEXT NOT NULL,
    "status" "WorkpaperStatus" NOT NULL DEFAULT 'DRAFT',
    "preparedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "scope" TEXT NOT NULL DEFAULT '',
    "population" TEXT NOT NULL DEFAULT '',
    "sampleSize" INTEGER,
    "sampleRationale" TEXT NOT NULL DEFAULT '',
    "conclusion" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "evidenceReferences" JSONB NOT NULL DEFAULT '[]',
    CONSTRAINT "Workpaper_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "WorkpaperRevision" (
    "id" TEXT NOT NULL,
    "workpaperId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scope" TEXT NOT NULL,
    "population" TEXT NOT NULL,
    "sampleSize" INTEGER,
    "sampleRationale" TEXT NOT NULL,
    "conclusion" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "evidenceReferences" JSONB NOT NULL,
    "decision" "WorkpaperDecision",
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    CONSTRAINT "WorkpaperRevision_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "Workpaper_internalAuditId_key" ON "Workpaper"("internalAuditId");
-- CreateIndex
CREATE INDEX "Workpaper_preparedById_idx" ON "Workpaper"("preparedById");
-- CreateIndex
CREATE INDEX "WorkpaperRevision_submittedById_idx" ON "WorkpaperRevision"("submittedById");
-- CreateIndex
CREATE INDEX "WorkpaperRevision_decidedById_idx" ON "WorkpaperRevision"("decidedById");
-- CreateIndex
CREATE UNIQUE INDEX "WorkpaperRevision_workpaperId_number_key" ON "WorkpaperRevision"("workpaperId", "number");
-- AddForeignKey
ALTER TABLE "Workpaper" ADD CONSTRAINT "Workpaper_internalAuditId_fkey" FOREIGN KEY ("internalAuditId") REFERENCES "InternalAudit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "Workpaper" ADD CONSTRAINT "Workpaper_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "WorkpaperRevision" ADD CONSTRAINT "WorkpaperRevision_workpaperId_fkey" FOREIGN KEY ("workpaperId") REFERENCES "Workpaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "WorkpaperRevision" ADD CONSTRAINT "WorkpaperRevision_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "WorkpaperRevision" ADD CONSTRAINT "WorkpaperRevision_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written constraints below: `prisma migrate diff` ignores CHECK constraints, so keep them in any later migration that rebuilds these tables.

ALTER TABLE "Workpaper" ADD CONSTRAINT "Workpaper_sampleSize_check" CHECK ("sampleSize" IS NULL OR "sampleSize" >= 0);
ALTER TABLE "Workpaper" ADD CONSTRAINT "Workpaper_references_check" CHECK (jsonb_typeof("evidenceReferences") = 'array');
ALTER TABLE "WorkpaperRevision" ADD CONSTRAINT "WorkpaperRevision_number_check" CHECK ("number" >= 1);

-- A decision is all or nothing: the decision, who decided and when are set together, a return carries a reason, and the decider is never
-- the one who submitted (the second-Internal-Auditor rule, kept even if an application path forgets it).
ALTER TABLE "WorkpaperRevision" ADD CONSTRAINT "WorkpaperRevision_decision_check" CHECK (
  ("decision" IS NULL AND "decidedById" IS NULL AND "decidedAt" IS NULL AND "decisionReason" IS NULL)
  OR ("decision" IS NOT NULL AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND "decidedById" <> "submittedById"
      AND ("decision" <> 'RETURNED' OR length(btrim(coalesce("decisionReason", ''))) > 0))
);

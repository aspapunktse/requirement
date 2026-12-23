-- Regulatory Change, slice 1 (#630): the record, its applicability decision and its history. Additive only.

-- CreateEnum
CREATE TYPE "RegulatoryChangeStatus" AS ENUM ('AWAITING_DECISION', 'APPLIES', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "RegulatoryChangeHistoryKind" AS ENUM ('CREATED', 'EDITED', 'DECIDED');

-- CreateTable
CREATE TABLE "RegulatoryChange" (
    "id" TEXT NOT NULL,
    "frameworkId" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "publicationDate" DATE NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "ownerId" TEXT NOT NULL,
    "actionDeadline" DATE NOT NULL,
    "status" "RegulatoryChangeStatus" NOT NULL DEFAULT 'AWAITING_DECISION',
    "decisionReason" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegulatoryChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulatoryChangeHistory" (
    "id" TEXT NOT NULL,
    "changeId" TEXT NOT NULL,
    "kind" "RegulatoryChangeHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegulatoryChangeHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RegulatoryChange_frameworkId_idx" ON "RegulatoryChange"("frameworkId");

-- CreateIndex
CREATE INDEX "RegulatoryChange_ownerId_idx" ON "RegulatoryChange"("ownerId");

-- CreateIndex
CREATE INDEX "RegulatoryChangeHistory_changeId_createdAt_idx" ON "RegulatoryChangeHistory"("changeId", "createdAt");

-- AddForeignKey
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_frameworkId_fkey" FOREIGN KEY ("frameworkId") REFERENCES "Framework"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulatoryChangeHistory" ADD CONSTRAINT "RegulatoryChangeHistory_changeId_fkey" FOREIGN KEY ("changeId") REFERENCES "RegulatoryChange"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written checks the schema can't express: text is never blank, and the status, decision and closure agree.
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_text_check" CHECK (btrim("sourceUrl") <> '' AND btrim("title") <> '' AND btrim("summary") <> '' AND ("decisionReason" IS NULL OR btrim("decisionReason") <> ''));
ALTER TABLE "RegulatoryChange" ADD CONSTRAINT "RegulatoryChange_decision_check" CHECK (
  ("status" = 'AWAITING_DECISION' AND "decisionReason" IS NULL AND "decidedById" IS NULL AND "decidedAt" IS NULL AND "closedAt" IS NULL)
  OR ("status" = 'APPLIES' AND "decisionReason" IS NOT NULL AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL)
  OR ("status" = 'NOT_APPLICABLE' AND "decisionReason" IS NOT NULL AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND "closedAt" IS NOT NULL)
);

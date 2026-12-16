-- Evidence renewal revisions (#578, slice 3 of #548). Additive only: one enum and two new tables, empty on creation. It copies,
-- links and changes nothing that exists, and on an empty database it creates empty tables. Nothing here can raise on existing data.

-- CreateEnum
CREATE TYPE "EvidenceRenewalDecision" AS ENUM ('ACCEPTED', 'RETURNED');

-- CreateTable
CREATE TABLE "EvidenceRenewalRevision" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attestationChecked" TEXT,
    "attestationCheckedOn" DATE,
    "decision" "EvidenceRenewalDecision",
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "returnReason" TEXT,

    CONSTRAINT "EvidenceRenewalRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceRenewalRevisionItem" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "required" BOOLEAN,
    "acceptedEvidenceId" TEXT,

    CONSTRAINT "EvidenceRenewalRevisionItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceRenewalRevision_requestId_number_key" ON "EvidenceRenewalRevision"("requestId", "number");

-- CreateIndex
CREATE INDEX "EvidenceRenewalRevisionItem_revisionId_idx" ON "EvidenceRenewalRevisionItem"("revisionId");

-- AddForeignKey
ALTER TABLE "EvidenceRenewalRevision" ADD CONSTRAINT "EvidenceRenewalRevision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "EvidenceRenewalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRenewalRevisionItem" ADD CONSTRAINT "EvidenceRenewalRevisionItem_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "EvidenceRenewalRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

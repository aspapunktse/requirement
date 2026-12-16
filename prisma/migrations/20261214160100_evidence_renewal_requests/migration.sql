-- Evidence renewal requests (#577, slice 2 of #548). Additive only: one enum and one new table, empty on creation. It copies,
-- links and changes nothing that exists, and on an empty database it creates an empty table.

-- CreateEnum
CREATE TYPE "EvidenceRenewalRequestState" AS ENUM ('OPEN', 'ACCEPTED', 'ENDED');

-- CreateTable
CREATE TABLE "EvidenceRenewalRequest" (
    "id" TEXT NOT NULL,
    "setupId" TEXT NOT NULL,
    "state" "EvidenceRenewalRequestState" NOT NULL DEFAULT 'OPEN',
    "dueDate" DATE NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,

    CONSTRAINT "EvidenceRenewalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EvidenceRenewalRequest_setupId_state_idx" ON "EvidenceRenewalRequest"("setupId", "state");

-- At most one non-final request per setup: the guard behind retries and concurrent runs of the daily job. Written by hand
-- (Prisma can't express a partial index). "Non-final" is every state but ACCEPTED and ENDED, so states added later (awaiting
-- review, returned, paused) are covered without changing it.
CREATE UNIQUE INDEX "EvidenceRenewalRequest_one_open_per_setup" ON "EvidenceRenewalRequest"("setupId") WHERE "state" NOT IN ('ACCEPTED', 'ENDED');

-- AddForeignKey
ALTER TABLE "EvidenceRenewalRequest" ADD CONSTRAINT "EvidenceRenewalRequest_setupId_fkey" FOREIGN KEY ("setupId") REFERENCES "EvidenceRenewalSetup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

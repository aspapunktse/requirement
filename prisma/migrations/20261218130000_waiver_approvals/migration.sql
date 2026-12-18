-- Waiver Approvals (#603, slice 1 of #550): the record, request and decision. Additive only: one enum, two new tables, their indexes
-- and keys, and two hand-written partial unique indexes the schema can't express (below). It adds no column to an existing table and
-- writes no row, so it can't raise on existing data, and on an empty database it changes nothing.

-- CreateEnum
CREATE TYPE "WaiverApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED');

-- CreateTable
CREATE TABLE "WaiverApproval" (
    "id" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "status" "WaiverApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rationale" TEXT NOT NULL,
    "residualExposure" TEXT NOT NULL,
    "requestedExpiry" DATE NOT NULL,
    "compensatingExplanation" TEXT,
    "riskId" TEXT,
    "controlAssessmentId" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    "expiresOn" DATE,
    "supersededById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaiverApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaiverApprovalCompensatingControl" (
    "waiverApprovalId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,

    CONSTRAINT "WaiverApprovalCompensatingControl_pkey" PRIMARY KEY ("waiverApprovalId","controlId")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaiverApproval_supersededById_key" ON "WaiverApproval"("supersededById");

-- CreateIndex
CREATE INDEX "WaiverApproval_systemId_controlId_idx" ON "WaiverApproval"("systemId", "controlId");

-- CreateIndex
CREATE INDEX "WaiverApproval_status_idx" ON "WaiverApproval"("status");

-- CreateIndex
CREATE INDEX "WaiverApproval_requestedById_idx" ON "WaiverApproval"("requestedById");

-- CreateIndex
CREATE INDEX "WaiverApproval_decidedById_idx" ON "WaiverApproval"("decidedById");

-- CreateIndex
CREATE INDEX "WaiverApprovalCompensatingControl_controlId_idx" ON "WaiverApprovalCompensatingControl"("controlId");

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_controlAssessmentId_fkey" FOREIGN KEY ("controlAssessmentId") REFERENCES "ControlAssessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApproval" ADD CONSTRAINT "WaiverApproval_supersededById_fkey" FOREIGN KEY ("supersededById") REFERENCES "WaiverApproval"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApprovalCompensatingControl" ADD CONSTRAINT "WaiverApprovalCompensatingControl_waiverApprovalId_fkey" FOREIGN KEY ("waiverApprovalId") REFERENCES "WaiverApproval"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiverApprovalCompensatingControl" ADD CONSTRAINT "WaiverApprovalCompensatingControl_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written rules the Prisma schema can't express: the database, not the app, keeps them true under concurrent requests and
-- decisions. At most one pending request per System and Control, and at most one approved (current) row per System and Control.
-- A later approval for the same pair first marks the earlier APPROVED row SUPERSEDED, in the same transaction.
CREATE UNIQUE INDEX "WaiverApproval_one_pending_per_system_control" ON "WaiverApproval"("systemId", "controlId") WHERE "status" = 'PENDING';

CREATE UNIQUE INDEX "WaiverApproval_one_approved_per_system_control" ON "WaiverApproval"("systemId", "controlId") WHERE "status" = 'APPROVED';

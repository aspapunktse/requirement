-- Evidence renewal setup per target and Organization Evidence (#576, slice 1 of #548). Additive only: three new tables and two
-- enums for the setup and its history, and one new table for the Organization's own Evidence. It copies, links and changes
-- nothing that exists, and on an empty database it creates empty tables.

-- CreateEnum
CREATE TYPE "EvidenceRenewalMode" AS ENUM ('EXPIRY', 'CADENCE');

-- CreateEnum
CREATE TYPE "EvidenceRenewalHistoryKind" AS ENUM ('ENABLED', 'UPDATED', 'REASSIGNED', 'DISABLED', 'RE_ENABLED');

-- CreateTable
CREATE TABLE "OrganizationEvidenceItem" (
    "id" TEXT NOT NULL,
    "organizationControlImplementationId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "OrganizationEvidenceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceRenewalSetup" (
    "id" TEXT NOT NULL,
    "controlAssessmentId" TEXT,
    "organizationControlImplementationId" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "reviewerId" TEXT NOT NULL,
    "mode" "EvidenceRenewalMode" NOT NULL,
    "cadenceMonths" INTEGER,
    "firstDueDate" DATE NOT NULL,
    "allowAttestationOnly" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EvidenceRenewalSetup_pkey" PRIMARY KEY ("id"),
    -- Exactly one target: a System's Control Assessment or an Organization Control Implementation.
    CONSTRAINT "EvidenceRenewalSetup_one_target" CHECK (("controlAssessmentId" IS NULL) <> ("organizationControlImplementationId" IS NULL)),
    -- A cadence has its months (at least 1), an expiry-driven setup has none.
    CONSTRAINT "EvidenceRenewalSetup_cadence" CHECK (
        ("mode" = 'CADENCE' AND "cadenceMonths" IS NOT NULL AND "cadenceMonths" >= 1)
        OR ("mode" = 'EXPIRY' AND "cadenceMonths" IS NULL)
    )
);

-- CreateTable
CREATE TABLE "EvidenceRenewalHistory" (
    "id" TEXT NOT NULL,
    "setupId" TEXT NOT NULL,
    "kind" "EvidenceRenewalHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "reason" TEXT,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvidenceRenewalHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationEvidenceItem_organizationControlImplementationI_idx" ON "OrganizationEvidenceItem"("organizationControlImplementationId");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceRenewalSetup_controlAssessmentId_key" ON "EvidenceRenewalSetup"("controlAssessmentId");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceRenewalSetup_organizationControlImplementationId_key" ON "EvidenceRenewalSetup"("organizationControlImplementationId");

-- CreateIndex
CREATE INDEX "EvidenceRenewalSetup_reviewerId_idx" ON "EvidenceRenewalSetup"("reviewerId");

-- CreateIndex
CREATE INDEX "EvidenceRenewalHistory_setupId_createdAt_idx" ON "EvidenceRenewalHistory"("setupId", "createdAt");

-- AddForeignKey
ALTER TABLE "OrganizationEvidenceItem" ADD CONSTRAINT "OrganizationEvidenceItem_organizationControlImplementation_fkey" FOREIGN KEY ("organizationControlImplementationId") REFERENCES "OrganizationControlImplementation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationEvidenceItem" ADD CONSTRAINT "OrganizationEvidenceItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRenewalSetup" ADD CONSTRAINT "EvidenceRenewalSetup_controlAssessmentId_fkey" FOREIGN KEY ("controlAssessmentId") REFERENCES "ControlAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRenewalSetup" ADD CONSTRAINT "EvidenceRenewalSetup_organizationControlImplementationId_fkey" FOREIGN KEY ("organizationControlImplementationId") REFERENCES "OrganizationControlImplementation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRenewalSetup" ADD CONSTRAINT "EvidenceRenewalSetup_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRenewalHistory" ADD CONSTRAINT "EvidenceRenewalHistory_setupId_fkey" FOREIGN KEY ("setupId") REFERENCES "EvidenceRenewalSetup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

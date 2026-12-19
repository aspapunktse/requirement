-- Organization Policies (#611, slice 2 of #552): the retained copy, Admin approval and the immutable approved version. Additive only:
-- five enum values on "OrganizationPolicyHistoryKind", one new enum ("PolicyRevision"), eleven nullable columns on
-- "OrganizationPolicyVersion", one new table ("OrganizationPolicyVersionFile") and their indexes, keys and three hand-written rules the
-- schema can't express (below). It writes no row and rewrites none, so it can't raise on existing data, and on an empty database it
-- changes nothing. Every existing version is a DRAFT (slice 1 created nothing else), so it keeps its state and has null approval
-- columns; the new CHECK constraints are satisfied by every such row. The new enum values aren't used here: ALTER TYPE ... ADD VALUE
-- can't be used in the transaction that adds it, and nothing in this migration needs to. "PolicyVersionState" already has SUBMITTED and
-- APPROVED (slice 1), so the constraints below may name them.

-- AlterEnum
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'DRAFT_COPY_ATTACHED';
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'DRAFT_COPY_REMOVED';
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'VERSION_SUBMITTED';
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'VERSION_APPROVED';
ALTER TYPE "OrganizationPolicyHistoryKind" ADD VALUE 'VERSION_SENT_BACK';

-- CreateEnum
CREATE TYPE "PolicyRevision" AS ENUM ('MAJOR', 'MINOR');

-- AlterTable
ALTER TABLE "OrganizationPolicyVersion" ADD COLUMN     "submittedById" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "returnReason" TEXT,
ADD COLUMN     "revision" "PolicyRevision",
ADD COLUMN     "versionMajor" INTEGER,
ADD COLUMN     "versionMinor" INTEGER,
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "publishedOn" DATE;

-- CreateTable
CREATE TABLE "OrganizationPolicyVersionFile" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadedById" TEXT,

    CONSTRAINT "OrganizationPolicyVersionFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationPolicyVersionFile_versionId_key" ON "OrganizationPolicyVersionFile"("versionId");

-- CreateIndex
CREATE INDEX "OrganizationPolicyVersion_submittedById_idx" ON "OrganizationPolicyVersion"("submittedById");

-- CreateIndex
CREATE INDEX "OrganizationPolicyVersion_approvedById_idx" ON "OrganizationPolicyVersion"("approvedById");

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersionFile" ADD CONSTRAINT "OrganizationPolicyVersionFile_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "OrganizationPolicyVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersionFile" ADD CONSTRAINT "OrganizationPolicyVersionFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- An approved version has everything its approval records, and a submitted one records who submitted it; the number is two positive
-- parts or none (a draft has none).
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_approved_complete" CHECK (
    "state" <> 'APPROVED'
    OR ("revision" IS NOT NULL AND "versionMajor" IS NOT NULL AND "versionMinor" IS NOT NULL AND "approvedById" IS NOT NULL
        AND "approvedAt" IS NOT NULL AND "publishedOn" IS NOT NULL AND "submittedById" IS NOT NULL AND "submittedAt" IS NOT NULL)
);
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_submitted_complete" CHECK (
    "state" <> 'SUBMITTED' OR ("submittedById" IS NOT NULL AND "submittedAt" IS NOT NULL)
);
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_number_positive" CHECK (
    ("versionMajor" IS NULL AND "versionMinor" IS NULL) OR ("versionMajor" >= 1 AND "versionMinor" >= 0)
);

-- At most one submitted version per policy (a draft can't be started while one waits), and a version number is used once per policy,
-- whatever the request order (the API locks the policy and turns a violation into a 409).
CREATE UNIQUE INDEX "OrganizationPolicyVersion_one_submitted" ON "OrganizationPolicyVersion"("policyId") WHERE "state" = 'SUBMITTED';
CREATE UNIQUE INDEX "OrganizationPolicyVersion_number_once" ON "OrganizationPolicyVersion"("policyId", "versionMajor", "versionMinor") WHERE "versionMajor" IS NOT NULL;

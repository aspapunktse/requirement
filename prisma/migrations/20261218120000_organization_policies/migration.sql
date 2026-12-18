-- Organization Policies (#610, slice 1 of #552): the policy record, its linked Organizational Controls, draft versions and the policy's
-- own history. Additive only: three enums, four new tables, their indexes and keys, and three hand-written rules the schema can't
-- express (below). It adds no column to an existing table and writes no row (no policy is seeded: the product owner creates the
-- Acceptable use policy in the app), so it can't raise on existing data, and on an empty database it changes nothing.

-- CreateEnum
CREATE TYPE "PolicyAudience" AS ENUM ('ALL_USERS', 'ROLES');

-- CreateEnum
CREATE TYPE "PolicyVersionState" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED');

-- CreateEnum
CREATE TYPE "OrganizationPolicyHistoryKind" AS ENUM ('POLICY_CREATED', 'POLICY_UPDATED', 'DRAFT_CREATED', 'DRAFT_UPDATED');

-- CreateTable
CREATE TABLE "OrganizationPolicy" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "audience" "PolicyAudience" NOT NULL,
    "audienceRoles" "UserRole"[],
    "cadenceMonths" INTEGER NOT NULL DEFAULT 12,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationPolicyControl" (
    "policyId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,

    CONSTRAINT "OrganizationPolicyControl_pkey" PRIMARY KEY ("policyId","controlId")
);

-- CreateTable
CREATE TABLE "OrganizationPolicyVersion" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "state" "PolicyVersionState" NOT NULL DEFAULT 'DRAFT',
    "documentUrl" TEXT NOT NULL,
    "summary" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationPolicyVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationPolicyHistory" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "versionId" TEXT,
    "kind" "OrganizationPolicyHistoryKind" NOT NULL,
    "detail" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationPolicyHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationPolicy_ownerId_idx" ON "OrganizationPolicy"("ownerId");

-- CreateIndex
CREATE INDEX "OrganizationPolicyControl_controlId_idx" ON "OrganizationPolicyControl"("controlId");

-- CreateIndex
CREATE INDEX "OrganizationPolicyVersion_policyId_state_idx" ON "OrganizationPolicyVersion"("policyId", "state");

-- CreateIndex
CREATE INDEX "OrganizationPolicyVersion_authorId_idx" ON "OrganizationPolicyVersion"("authorId");

-- CreateIndex
CREATE INDEX "OrganizationPolicyHistory_policyId_createdAt_idx" ON "OrganizationPolicyHistory"("policyId", "createdAt");

-- AddForeignKey
ALTER TABLE "OrganizationPolicy" ADD CONSTRAINT "OrganizationPolicy_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyControl" ADD CONSTRAINT "OrganizationPolicyControl_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "OrganizationPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyControl" ADD CONSTRAINT "OrganizationPolicyControl_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "OrganizationPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyVersion" ADD CONSTRAINT "OrganizationPolicyVersion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationPolicyHistory" ADD CONSTRAINT "OrganizationPolicyHistory_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "OrganizationPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A policy's cadence is a positive whole number of months.
ALTER TABLE "OrganizationPolicy" ADD CONSTRAINT "OrganizationPolicy_cadenceMonths_positive" CHECK ("cadenceMonths" > 0);

-- Readers are either all active Users (no roles) or a non-empty set of roles.
ALTER TABLE "OrganizationPolicy" ADD CONSTRAINT "OrganizationPolicy_audience_roles_consistent" CHECK (
    ("audience" = 'ALL_USERS' AND cardinality("audienceRoles") = 0)
    OR ("audience" = 'ROLES' AND cardinality("audienceRoles") > 0)
);

-- At most one draft per policy, whatever the request order (the API turns the violation into a 409).
CREATE UNIQUE INDEX "OrganizationPolicyVersion_one_draft" ON "OrganizationPolicyVersion"("policyId") WHERE "state" = 'DRAFT';

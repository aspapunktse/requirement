-- Recurring Internal Audits (#475): a template (Controls with questions, a System filter, a frequency) and, on
-- InternalAudit, the template, period and frequency of a run. Add-only: new tables, new nullable columns and two new
-- Change Event actions (not used in this migration). No existing row is read, changed or deleted, so nothing here can
-- raise; every existing audit keeps a null template and stays an ordinary audit. The unique (template, period) pair is
-- what makes a double-fired cron safe (nulls are distinct, so ad-hoc audits are unaffected).

-- CreateEnum
CREATE TYPE "AuditFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY');

-- AlterEnum
ALTER TYPE "ChangeEventAction" ADD VALUE 'RECURRING_AUDIT_TEMPLATE_CHANGED';
ALTER TYPE "ChangeEventAction" ADD VALUE 'RECURRING_AUDIT_RUN_CREATED';

-- AlterTable
ALTER TABLE "InternalAudit" ADD COLUMN     "frequency" "AuditFrequency",
ADD COLUMN     "periodStart" DATE,
ADD COLUMN     "recurringTemplateId" TEXT;

-- CreateTable
CREATE TABLE "RecurringInternalAudit" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scopeDescription" TEXT NOT NULL DEFAULT '',
    "frequency" "AuditFrequency" NOT NULL,
    "dueAfterDays" INTEGER NOT NULL DEFAULT 30,
    "includeOrganization" BOOLEAN NOT NULL DEFAULT false,
    "filterFrameworkId" TEXT,
    "filterFacetId" TEXT,
    "filterBusinessUnitId" TEXT,
    "filterStatus" "OnboardingStatus",
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecurringInternalAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringInternalAuditControl" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,

    CONSTRAINT "RecurringInternalAuditControl_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringInternalAuditQuestion" (
    "id" TEXT NOT NULL,
    "templateControlId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "guidance" TEXT,

    CONSTRAINT "RecurringInternalAuditQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecurringInternalAudit_createdById_idx" ON "RecurringInternalAudit"("createdById");

-- CreateIndex
CREATE INDEX "RecurringInternalAuditControl_controlId_idx" ON "RecurringInternalAuditControl"("controlId");

-- CreateIndex
CREATE UNIQUE INDEX "RecurringInternalAuditControl_templateId_controlId_key" ON "RecurringInternalAuditControl"("templateId", "controlId");

-- CreateIndex
CREATE UNIQUE INDEX "RecurringInternalAuditQuestion_templateControlId_position_key" ON "RecurringInternalAuditQuestion"("templateControlId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "InternalAudit_recurringTemplateId_periodStart_key" ON "InternalAudit"("recurringTemplateId", "periodStart");

-- AddForeignKey
ALTER TABLE "InternalAudit" ADD CONSTRAINT "InternalAudit_recurringTemplateId_fkey" FOREIGN KEY ("recurringTemplateId") REFERENCES "RecurringInternalAudit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringInternalAudit" ADD CONSTRAINT "RecurringInternalAudit_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringInternalAuditControl" ADD CONSTRAINT "RecurringInternalAuditControl_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "RecurringInternalAudit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringInternalAuditControl" ADD CONSTRAINT "RecurringInternalAuditControl_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringInternalAuditQuestion" ADD CONSTRAINT "RecurringInternalAuditQuestion_templateControlId_fkey" FOREIGN KEY ("templateControlId") REFERENCES "RecurringInternalAuditControl"("id") ON DELETE CASCADE ON UPDATE CASCADE;


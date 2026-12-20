-- CreateEnum
CREATE TYPE "ProcessingDecisionStep" AS ENUM ('SCREENING', 'DPIA');

-- CreateEnum
CREATE TYPE "ProcessingDecisionOutcome" AS ENUM ('DPIA_REQUIRED', 'DPIA_NOT_REQUIRED', 'APPROVED', 'APPROVED_WITH_CONDITIONS', 'REJECTED');

-- AlterEnum (the new values are not used in this migration)
ALTER TYPE "ProcessingActivityHistoryKind" ADD VALUE 'SCREENED';
ALTER TYPE "ProcessingActivityHistoryKind" ADD VALUE 'DPIA_DECIDED';
ALTER TYPE "ProcessingActivityHistoryKind" ADD VALUE 'REOPENED';

-- AlterTable: existing activities start in cycle 1, with no decision, so every one needs screening.
ALTER TABLE "ProcessingActivity" ADD COLUMN "decisionCycle" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "ProcessingActivityDecision" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "step" "ProcessingDecisionStep" NOT NULL,
    "outcome" "ProcessingDecisionOutcome" NOT NULL,
    "reason" TEXT NOT NULL,
    "assessmentUrl" TEXT,
    "deciderId" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessingActivityDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingActivityDecision_activityId_cycle_step_key" ON "ProcessingActivityDecision"("activityId", "cycle", "step");

-- AddForeignKey
ALTER TABLE "ProcessingActivityDecision" ADD CONSTRAINT "ProcessingActivityDecision_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "ProcessingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Business continuity, slice 2 (#651 of #558): the recovery plan, Recovery Exercises, sign-off and the follow-up Risk.
-- Only adds things: three enums, two new values on existing enums (not used in this migration), three tables, one nullable column.

-- New values (only added here; the application uses them later).
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'PLAN_DRAFTED';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'PLAN_EDITED';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'PLAN_APPROVED';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'EXERCISE_RECORDED';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'EXERCISE_RESUBMITTED';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'EXERCISE_SIGNED_OFF';
ALTER TYPE "BusinessServiceHistoryKind" ADD VALUE 'EXERCISE_RETURNED';
ALTER TYPE "RiskSource" ADD VALUE 'RECOVERY_EXERCISE';

-- CreateEnum
CREATE TYPE "RecoveryPlanStatus" AS ENUM ('DRAFT', 'APPROVED');

-- CreateEnum
CREATE TYPE "RecoveryExerciseResult" AS ENUM ('PASSED', 'PARTLY_PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "RecoveryExerciseStatus" AS ENUM ('SUBMITTED', 'SIGNED_OFF', 'RETURNED');

-- AlterTable
ALTER TABLE "Risk" ADD COLUMN "recoveryExerciseId" TEXT;

-- CreateTable
CREATE TABLE "RecoveryPlanVersion" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "link" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "RecoveryPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "RecoveryPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryExercise" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "scenario" TEXT NOT NULL,
    "result" "RecoveryExerciseResult" NOT NULL,
    "findings" TEXT,
    "status" "RecoveryExerciseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "planVersionId" TEXT,
    "recordedById" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "RecoveryExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryExerciseDependency" (
    "id" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "systemId" TEXT,
    "vendorId" TEXT,
    "achievedRecoveryTimeHours" INTEGER NOT NULL,
    "achievedRecoveryPointMinutes" INTEGER NOT NULL,
    "targetRecoveryTimeHours" INTEGER NOT NULL,
    "targetRecoveryPointMinutes" INTEGER NOT NULL,

    CONSTRAINT "RecoveryExerciseDependency_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryPlanVersion_serviceId_number_key" ON "RecoveryPlanVersion"("serviceId", "number");

-- CreateIndex
CREATE INDEX "RecoveryExercise_serviceId_date_idx" ON "RecoveryExercise"("serviceId", "date");

-- CreateIndex
CREATE INDEX "RecoveryExercise_status_idx" ON "RecoveryExercise"("status");

-- CreateIndex
CREATE INDEX "RecoveryExerciseDependency_systemId_idx" ON "RecoveryExerciseDependency"("systemId");

-- CreateIndex
CREATE INDEX "RecoveryExerciseDependency_vendorId_idx" ON "RecoveryExerciseDependency"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryExerciseDependency_exerciseId_systemId_key" ON "RecoveryExerciseDependency"("exerciseId", "systemId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryExerciseDependency_exerciseId_vendorId_key" ON "RecoveryExerciseDependency"("exerciseId", "vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "Risk_recoveryExerciseId_key" ON "Risk"("recoveryExerciseId");

-- AddForeignKey
ALTER TABLE "Risk" ADD CONSTRAINT "Risk_recoveryExerciseId_fkey" FOREIGN KEY ("recoveryExerciseId") REFERENCES "RecoveryExercise"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryPlanVersion" ADD CONSTRAINT "RecoveryPlanVersion_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BusinessService"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryExercise" ADD CONSTRAINT "RecoveryExercise_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BusinessService"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryExercise" ADD CONSTRAINT "RecoveryExercise_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "RecoveryPlanVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryExerciseDependency" ADD CONSTRAINT "RecoveryExerciseDependency_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "RecoveryExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryExerciseDependency" ADD CONSTRAINT "RecoveryExerciseDependency_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryExerciseDependency" ADD CONSTRAINT "RecoveryExerciseDependency_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written checks the schema can't express.
-- A plan version: a numbered http(s) link with a summary; approved exactly when it says who approved and when.
ALTER TABLE "RecoveryPlanVersion" ADD CONSTRAINT "RecoveryPlanVersion_link_check" CHECK ("link" ~* '^https?://[^[:space:]]+$' AND btrim("summary") <> '' AND "number" >= 1);
ALTER TABLE "RecoveryPlanVersion" ADD CONSTRAINT "RecoveryPlanVersion_approval_check" CHECK (("status" = 'APPROVED') = ("approvedById" IS NOT NULL AND "approvedAt" IS NOT NULL));

-- An approved plan version is immutable: it can't be updated, and can't be deleted unless its Business Service is being deleted
-- (the cascade runs after the service row is gone, so the service no longer exists here).
CREATE FUNCTION "RecoveryPlanVersion_immutable"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" = 'APPROVED' AND EXISTS (SELECT 1 FROM "BusinessService" WHERE "id" = OLD."serviceId") THEN
      RAISE EXCEPTION 'An approved recovery plan version can not be deleted' USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'APPROVED' THEN
    RAISE EXCEPTION 'An approved recovery plan version can not be changed' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "RecoveryPlanVersion_immutable" BEFORE UPDATE OR DELETE ON "RecoveryPlanVersion" FOR EACH ROW EXECUTE FUNCTION "RecoveryPlanVersion_immutable"();

-- An exercise: a scenario; findings required unless it passed; a decision says who made it, a return says why.
ALTER TABLE "RecoveryExercise" ADD CONSTRAINT "RecoveryExercise_text_check" CHECK (btrim("scenario") <> '' AND ("result" = 'PASSED' OR btrim(COALESCE("findings", '')) <> ''));
ALTER TABLE "RecoveryExercise" ADD CONSTRAINT "RecoveryExercise_decision_check" CHECK (
  ("status" = 'SUBMITTED' AND "decidedById" IS NULL AND "decidedAt" IS NULL AND "decisionNote" IS NULL)
  OR ("status" = 'SIGNED_OFF' AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL)
  OR ("status" = 'RETURNED' AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND btrim(COALESCE("decisionNote", '')) <> '')
);

-- A result row is for exactly one of a System or a Vendor; the numbers are whole and 0 or more (the columns are INTEGER already).
ALTER TABLE "RecoveryExerciseDependency" ADD CONSTRAINT "RecoveryExerciseDependency_one_target_check" CHECK (("systemId" IS NULL) <> ("vendorId" IS NULL));
ALTER TABLE "RecoveryExerciseDependency" ADD CONSTRAINT "RecoveryExerciseDependency_numbers_check" CHECK ("achievedRecoveryTimeHours" >= 0 AND "achievedRecoveryPointMinutes" >= 0 AND "targetRecoveryTimeHours" >= 0 AND "targetRecoveryPointMinutes" >= 0);

-- Risk rubric and inherent/residual ratings (#634, #554 slice 1).
-- Adds the versioned rubric, its levels, the append-only rating rows and their mitigating Controls, and seeds rubric version 1.
-- Rewrites no Risk: a Risk with no RiskRating row is a legacy assessment and keeps its severity and likelihood.
-- RISK_RATED is added by the previous migration (a new enum value can't be used in the migration that adds it).

-- CreateEnum
CREATE TYPE "RiskRubricAxis" AS ENUM ('LIKELIHOOD', 'IMPACT');

-- CreateEnum
CREATE TYPE "RiskTreatment" AS ENUM ('MITIGATE', 'ACCEPT', 'TRANSFER', 'AVOID');

-- CreateTable
CREATE TABLE "RiskRubric" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskRubric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskRubricLevel" (
    "id" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "axis" "RiskRubricAxis" NOT NULL,
    "level" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "RiskRubricLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskRating" (
    "id" TEXT NOT NULL,
    "riskId" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "inherentLikelihood" INTEGER NOT NULL,
    "inherentImpact" INTEGER NOT NULL,
    "residualLikelihood" INTEGER,
    "residualImpact" INTEGER,
    "treatment" "RiskTreatment",
    "treatmentDecidedOn" DATE,
    "actorId" TEXT,
    "ratedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskRatingControl" (
    "id" TEXT NOT NULL,
    "ratingId" TEXT NOT NULL,
    "controlId" TEXT,
    "controlCode" TEXT NOT NULL,

    CONSTRAINT "RiskRatingControl_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiskRubric_version_key" ON "RiskRubric"("version");

-- CreateIndex
CREATE UNIQUE INDEX "RiskRubricLevel_rubricId_axis_level_key" ON "RiskRubricLevel"("rubricId", "axis", "level");

-- CreateIndex
CREATE INDEX "RiskRating_riskId_ratedAt_idx" ON "RiskRating"("riskId", "ratedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RiskRatingControl_ratingId_controlId_key" ON "RiskRatingControl"("ratingId", "controlId");

-- CreateIndex
CREATE INDEX "RiskRatingControl_controlId_idx" ON "RiskRatingControl"("controlId");

-- AddForeignKey
ALTER TABLE "RiskRubricLevel" ADD CONSTRAINT "RiskRubricLevel_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "RiskRubric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRating" ADD CONSTRAINT "RiskRating_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRating" ADD CONSTRAINT "RiskRating_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "RiskRubric"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRating" ADD CONSTRAINT "RiskRating_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRatingControl" ADD CONSTRAINT "RiskRatingControl_ratingId_fkey" FOREIGN KEY ("ratingId") REFERENCES "RiskRating"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskRatingControl" ADD CONSTRAINT "RiskRatingControl_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A rating is a score of 1-5 on each axis; the residual pair and the treatment pair are all-or-nothing.
ALTER TABLE "RiskRating" ADD CONSTRAINT "RiskRating_scores_check" CHECK (
    "inherentLikelihood" BETWEEN 1 AND 5 AND "inherentImpact" BETWEEN 1 AND 5
    AND ("residualLikelihood" IS NULL) = ("residualImpact" IS NULL)
    AND ("residualLikelihood" IS NULL OR ("residualLikelihood" BETWEEN 1 AND 5 AND "residualImpact" BETWEEN 1 AND 5))
    AND ("treatment" IS NULL) = ("treatmentDecidedOn" IS NULL)
);

-- Seed rubric version 1. Keyed by the unique version number and the (rubric, axis, level) key, so a re-run changes nothing,
-- and it does not depend on any other row.
INSERT INTO "RiskRubric" ("id", "version", "name")
VALUES ('risk-rubric-v1', 1, 'Likelihood x impact, 1-5')
ON CONFLICT ("version") DO NOTHING;

INSERT INTO "RiskRubricLevel" ("id", "rubricId", "axis", "level", "label", "description")
SELECT 'risk-rubric-v1-' || lower(v.axis) || '-' || v.level, r."id", v.axis::"RiskRubricAxis", v.level, v.label, v.description
FROM "RiskRubric" r,
(VALUES
  ('LIKELIHOOD', 1, 'Rare', 'Could happen only in exceptional circumstances.'),
  ('LIKELIHOOD', 2, 'Unlikely', 'Not expected, but possible within a few years.'),
  ('LIKELIHOOD', 3, 'Possible', 'Could happen within a year.'),
  ('LIKELIHOOD', 4, 'Likely', 'Expected to happen within a year.'),
  ('LIKELIHOOD', 5, 'Almost certain', 'Expected to happen, or already happening.'),
  ('IMPACT', 1, 'Negligible', 'No noticeable effect on the business, customers or compliance.'),
  ('IMPACT', 2, 'Minor', 'Limited effect, absorbed within normal operations.'),
  ('IMPACT', 3, 'Moderate', 'Noticeable effect on operations, customers or compliance, recoverable with effort.'),
  ('IMPACT', 4, 'Major', 'Serious effect: significant disruption, loss or a regulatory finding.'),
  ('IMPACT', 5, 'Severe', 'Critical effect on the business, with lasting damage or a major breach of obligations.')
) AS v(axis, level, label, description)
WHERE r."version" = 1
ON CONFLICT ("rubricId", "axis", "level") DO NOTHING;

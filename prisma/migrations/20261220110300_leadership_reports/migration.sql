-- CreateEnum
CREATE TYPE "LeadershipMeasureKey" AS ENUM ('COMPLIANCE_PERCENTAGE', 'OVERDUE_RISKS', 'OPEN_CORRECTIVE_ACTIONS', 'CURRENT_WAIVER_APPROVALS', 'EXPIRED_WAIVER_APPROVALS');

-- CreateTable
CREATE TABLE "LeadershipReport" (
    "id" TEXT NOT NULL,
    "businessUnitId" TEXT,
    "boundaryId" TEXT,
    "month" DATE NOT NULL,
    "reportingDate" DATE NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "frozenAt" TIMESTAMP(3),
    "frozenById" TEXT,
    "frozenScopeName" TEXT,

    CONSTRAINT "LeadershipReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadershipReportMeasure" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "key" "LeadershipMeasureKey" NOT NULL,
    "commentary" TEXT,
    "commentaryUpdatedAt" TIMESTAMP(3),
    "commentaryUpdatedById" TEXT,
    "frozen" JSONB,

    CONSTRAINT "LeadershipReportMeasure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadershipReport_month_idx" ON "LeadershipReport"("month");

-- CreateIndex
CREATE INDEX "LeadershipReport_createdById_idx" ON "LeadershipReport"("createdById");

-- CreateIndex
CREATE INDEX "LeadershipReport_frozenById_idx" ON "LeadershipReport"("frozenById");

-- CreateIndex
CREATE UNIQUE INDEX "LeadershipReport_businessUnitId_month_key" ON "LeadershipReport"("businessUnitId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "LeadershipReport_boundaryId_month_key" ON "LeadershipReport"("boundaryId", "month");

-- CreateIndex
CREATE INDEX "LeadershipReportMeasure_commentaryUpdatedById_idx" ON "LeadershipReportMeasure"("commentaryUpdatedById");

-- CreateIndex
CREATE UNIQUE INDEX "LeadershipReportMeasure_reportId_key_key" ON "LeadershipReportMeasure"("reportId", "key");

-- AddForeignKey
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_businessUnitId_fkey" FOREIGN KEY ("businessUnitId") REFERENCES "BusinessUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "ComplianceBoundary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_frozenById_fkey" FOREIGN KEY ("frozenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReportMeasure" ADD CONSTRAINT "LeadershipReportMeasure_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "LeadershipReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReportMeasure" ADD CONSTRAINT "LeadershipReportMeasure_commentaryUpdatedById_fkey" FOREIGN KEY ("commentaryUpdatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A report is for exactly one scope, a Business Unit or a Compliance Boundary (#642). `prisma migrate diff` ignores CHECK
-- constraints: keep these in any later migration that rebuilds the table.
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_one_scope_check" CHECK (("businessUnitId" IS NULL) <> ("boundaryId" IS NULL));

-- `month` is the first day of a month and the reporting date lies inside it.
ALTER TABLE "LeadershipReport" ADD CONSTRAINT "LeadershipReport_month_check" CHECK (
  "month" = date_trunc('month', "month")::date
  AND "reportingDate" >= "month"
  AND "reportingDate" < ("month" + INTERVAL '1 month')::date
);

-- Daily compliance snapshots (#466): two new tables, no existing row or column changes.

-- CreateTable
CREATE TABLE "ComplianceSnapshot" (
    "id" TEXT NOT NULL,
    "systemId" TEXT NOT NULL,
    "frameworkId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "met" INTEGER NOT NULL,
    "partiallyMet" INTEGER NOT NULL,
    "notMet" INTEGER NOT NULL,
    "notApplicable" INTEGER NOT NULL,
    "percentage" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplianceSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoundaryComplianceSnapshot" (
    "id" TEXT NOT NULL,
    "boundaryId" TEXT NOT NULL,
    "frameworkId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "met" INTEGER NOT NULL,
    "partiallyMet" INTEGER NOT NULL,
    "notMet" INTEGER NOT NULL,
    "notApplicable" INTEGER NOT NULL,
    "percentage" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoundaryComplianceSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComplianceSnapshot_frameworkId_idx" ON "ComplianceSnapshot"("frameworkId");

-- CreateIndex
CREATE INDEX "ComplianceSnapshot_day_idx" ON "ComplianceSnapshot"("day");

-- CreateIndex
CREATE UNIQUE INDEX "ComplianceSnapshot_systemId_frameworkId_day_key" ON "ComplianceSnapshot"("systemId", "frameworkId", "day");

-- CreateIndex
CREATE INDEX "BoundaryComplianceSnapshot_frameworkId_idx" ON "BoundaryComplianceSnapshot"("frameworkId");

-- CreateIndex
CREATE INDEX "BoundaryComplianceSnapshot_day_idx" ON "BoundaryComplianceSnapshot"("day");

-- CreateIndex
CREATE UNIQUE INDEX "BoundaryComplianceSnapshot_boundaryId_frameworkId_day_key" ON "BoundaryComplianceSnapshot"("boundaryId", "frameworkId", "day");

-- AddForeignKey
ALTER TABLE "ComplianceSnapshot" ADD CONSTRAINT "ComplianceSnapshot_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "System"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceSnapshot" ADD CONSTRAINT "ComplianceSnapshot_frameworkId_fkey" FOREIGN KEY ("frameworkId") REFERENCES "Framework"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryComplianceSnapshot" ADD CONSTRAINT "BoundaryComplianceSnapshot_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "ComplianceBoundary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryComplianceSnapshot" ADD CONSTRAINT "BoundaryComplianceSnapshot_frameworkId_fkey" FOREIGN KEY ("frameworkId") REFERENCES "Framework"("id") ON DELETE CASCADE ON UPDATE CASCADE;

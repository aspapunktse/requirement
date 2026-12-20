-- CreateTable
CREATE TABLE "LeadershipReportShare" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sharedById" TEXT,
    "sharedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadershipReportShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadershipReportShare_userId_idx" ON "LeadershipReportShare"("userId");

-- CreateIndex
CREATE INDEX "LeadershipReportShare_sharedById_idx" ON "LeadershipReportShare"("sharedById");

-- CreateIndex
CREATE UNIQUE INDEX "LeadershipReportShare_reportId_userId_key" ON "LeadershipReportShare"("reportId", "userId");

-- AddForeignKey
ALTER TABLE "LeadershipReportShare" ADD CONSTRAINT "LeadershipReportShare_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "LeadershipReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReportShare" ADD CONSTRAINT "LeadershipReportShare_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadershipReportShare" ADD CONSTRAINT "LeadershipReportShare_sharedById_fkey" FOREIGN KEY ("sharedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

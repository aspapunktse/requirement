-- #683: the quarter (1 to 4) of the plan's year an Audit Plan entry is planned for. Optional and additive: existing entries have none.
ALTER TABLE "AuditPlanEntry" ADD COLUMN "plannedQuarter" INTEGER;
ALTER TABLE "AuditPlanEntry" ADD CONSTRAINT "AuditPlanEntry_plannedQuarter_check" CHECK ("plannedQuarter" BETWEEN 1 AND 4);

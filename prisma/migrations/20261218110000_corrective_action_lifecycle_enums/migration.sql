-- The lifecycle values of a Corrective Action (#588, slice 3 of #547): its submitted, returned and verified statuses and the
-- three Change Event actions. Added on their own: Postgres can't use an enum value in the transaction that adds it, so the
-- next migration (and the code) uses them only after this one. Additive, no data touched; existing actions stay OPEN.
ALTER TYPE "CorrectiveActionStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "CorrectiveActionStatus" ADD VALUE IF NOT EXISTS 'RETURNED';
ALTER TYPE "CorrectiveActionStatus" ADD VALUE IF NOT EXISTS 'VERIFIED';
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'CORRECTIVE_ACTION_SUBMITTED';
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'CORRECTIVE_ACTION_DECIDED';
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'CORRECTIVE_ACTION_CHANGED';

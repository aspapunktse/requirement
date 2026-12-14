-- The Evidence renewal history kinds of an opened and an accepted request (#577). Added on their own: Postgres can't use an enum
-- value in the transaction that adds it, so the code uses them only after this migration. Additive, no data touched.
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_OPENED';
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_ACCEPTED';

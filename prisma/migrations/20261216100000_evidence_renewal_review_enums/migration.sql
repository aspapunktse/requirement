-- The Evidence renewal states and history kinds of submission and review (#578). Added on their own: Postgres can't use an enum
-- value in the transaction that adds it, so the code and the next migration use them only after this one. Additive, no data touched.
-- The partial unique index "EvidenceRenewalRequest_one_open_per_setup" excludes only ACCEPTED and ENDED, so these two new
-- non-final states are covered by it unchanged.
ALTER TYPE "EvidenceRenewalRequestState" ADD VALUE IF NOT EXISTS 'AWAITING_REVIEW';
ALTER TYPE "EvidenceRenewalRequestState" ADD VALUE IF NOT EXISTS 'RETURNED';
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_SUBMITTED';
ALTER TYPE "EvidenceRenewalHistoryKind" ADD VALUE IF NOT EXISTS 'REQUEST_RETURNED';

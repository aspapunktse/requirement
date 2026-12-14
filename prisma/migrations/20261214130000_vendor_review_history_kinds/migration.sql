-- The Vendor review history kinds of scope changes, submitting and returning (#569). Added on their own: Postgres can't use an enum
-- value in the transaction that adds it, so the code uses them only after this migration. Additive, no data touched.
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'SCOPE_ADDED';
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'SCOPE_REMOVED';
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'REVIEW_SUBMITTED';
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'REVIEW_RETURNED';

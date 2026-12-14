-- The VendorReviewHistoryKind values the decision of a Vendor review uses (#570, slice 4 of #549). Additive only. They get their own
-- migration because an enum value added with ALTER TYPE ... ADD VALUE can't be used in the migration that adds it; the next
-- migration adds the columns and the table, and nothing in either writes a row.

ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'REVIEW_DECIDED';
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'ESCALATION_ACKNOWLEDGED';
ALTER TYPE "VendorReviewHistoryKind" ADD VALUE IF NOT EXISTS 'FOLLOW_UP_DONE';

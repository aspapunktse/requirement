-- The Vendor history kinds of the Critical flag (#568). Added on their own: Postgres can't use an enum value in the
-- transaction that adds it, so the code uses them only after this migration. Additive, no data touched.
ALTER TYPE "VendorChangeKind" ADD VALUE IF NOT EXISTS 'CRITICAL_SET';
ALTER TYPE "VendorChangeKind" ADD VALUE IF NOT EXISTS 'CRITICAL_CLEARED';

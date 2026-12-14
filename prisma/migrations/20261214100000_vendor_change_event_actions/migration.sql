-- The Change Event actions of the Vendor register (#561). Added on their own: Postgres can't use an enum value in the
-- transaction that adds it, so the next migration (and the code) uses them only after this one. Additive, no data touched.
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'VENDOR_LINK_CHANGED';
ALTER TYPE "ChangeEventAction" ADD VALUE IF NOT EXISTS 'VENDOR_CHANGED';

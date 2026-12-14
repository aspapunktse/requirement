/**
 * Read-only pre-check for linking the legacy vendor details to the shared Vendor record (#562, #358).
 *
 * Every System that predates the Vendor register has only free-text vendor details. This groups the unresolved ones (no linked
 * Vendor, a legacy vendor name set) by normalized name and reports, for the database in DATABASE_URL: the groups, spelling
 * variants that may be the same supplier, conflicting website or trust URLs within a group, and existing Vendors each group
 * may already be. It writes nothing (only SELECTs) and always exits 0 once it has read the database: it reports, it does not
 * gate anything. The links themselves are made by an Admin or Compliance Manager on the Legacy vendors admin page.
 *
 *   npx tsx scripts/check-vendor-migration.ts
 */
import { prisma } from "../src/lib/prisma";
import { loadLegacyReport } from "../src/lib/legacy-vendors";

async function main() {
  const { groups, systemCount, linkableCount } = await loadLegacyReport();
  console.log(`Unresolved legacy rows: ${systemCount} System(s) (${linkableCount} linkable) in ${groups.length} group(s)`);
  if (groups.length === 0) console.log("  (none: nothing to link)");
  for (const group of groups) {
    console.log(`\n${group.name}: ${group.systems.length} System(s)`);
    if (group.spellings.length > 1) console.log(`  spellings: ${group.spellings.map((s) => `"${s.name}" x${s.count}`).join(", ")}`);
    if (group.websiteConflict) console.log(`  CONFLICT, website: ${group.websiteUrls.join(" | ")}`);
    if (group.trustConflict) console.log(`  CONFLICT, trust page: ${group.trustUrls.join(" | ")}`);
    for (const closed of group.systems.filter((system) => system.closed)) console.log(`  closed (read-only, can't be linked): "${closed.name}"`);
    for (const similar of group.similarGroups) console.log(`  possible variant of: "${similar.name}" (${similar.match})`);
    for (const vendor of group.likelyVendors) console.log(`  existing Vendor: "${vendor.name}" (${vendor.match}${vendor.retired ? ", retired" : ""})`);
  }
  const conflicts = groups.filter((group) => group.websiteConflict || group.trustConflict).length;
  const variants = groups.filter((group) => group.similarGroups.length > 0).length;
  console.log(`\nSUMMARY: ${groups.length} group(s), ${conflicts} with URL conflicts, ${variants} with possible spelling variants. Nothing was written.`);
}

main()
  .catch((error) => {
    console.error("Could not read the database:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

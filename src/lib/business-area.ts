import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Either the shared client or a transaction client, so a caller can read in its own (RepeatableRead) snapshot. */
type AreaClient = Pick<Prisma.TransactionClient, "system" | "businessUnit">;

/**
 * The Systems of a Business Area (#665): every System that declares at least one Business Unit in the area,
 * **each System once** even if it declares several of the area's units. Totals for a Business Area (#636, #644)
 * are pooled over this list, never summed per unit. A Business Area is for reporting only, so this says nothing
 * about which Controls apply. Pass a transaction client to read in the caller's snapshot.
 */
export function systemsOfBusinessArea(businessAreaId: string, db: AreaClient = prisma) {
  // One `some` over the units, so a System declaring several of the area's units is one row.
  return db.system.findMany({
    where: { businessUnits: { some: { businessAreaId } } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** The Business Units in a Business Area. */
export function businessUnitsOfBusinessArea(businessAreaId: string, db: AreaClient = prisma) {
  return db.businessUnit.findMany({ where: { businessAreaId }, orderBy: { name: "asc" } });
}

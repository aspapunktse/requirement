import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * How `prisma/seed.ts` writes a Control (#46): created when its code is new, and never updated when it exists. A Control is
 * edited through the app, where the change is kept as a Definition Revision and the affected Systems are asked to re-check; a
 * re-seed after the seed data was edited must not rewrite the text of a Control Systems were assessed against. Requirements
 * are seeded the same way.
 */
export function upsertSeedControl(client: Pick<PrismaClient, "control">, data: Prisma.ControlUncheckedCreateInput) {
  return client.control.upsert({ where: { code: data.code }, update: {}, create: data });
}

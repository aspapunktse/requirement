import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { canCurateInformationTypes } from "@/lib/information-type";
import { listInformationTypes } from "@/lib/information-type-data";
import { listSensitivityLevels } from "@/lib/sensitivity-level-data";
import { InformationTypesRegister } from "./InformationTypesRegister";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { accessState } from "@/components/access/access-state";

/**
 * The Information Type catalogue (#303, ADR 0012), design proposal A "Register and drawer" (#302): a register
 * table with a drawer that edits a type (the Compliance Manager and Admin) or shows which Systems declare it
 * (everyone else). Every signed-in role reads it. The table and the Sensitivity Levels are read in one snapshot.
 */
export default async function InformationTypesPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "information-types", state: "no-user" });
  }

  const canCurate = canCurateInformationTypes(user);
  const { types, levels, frameworkChoices } = await prisma.$transaction(
    async (tx) => ({
      types: await listInformationTypes(tx, canCurate),
      levels: await listSensitivityLevels(tx),
      // A curator picks a type's suggested Frameworks from every Framework but the base one (always in scope).
      frameworkChoices: canCurate
        ? await tx.framework.findMany({ where: { isBase: false }, select: { id: true, name: true, version: true, status: true }, orderBy: [{ name: "asc" }, { version: "asc" }] })
        : [],
    }),
    READ_SNAPSHOT,
  );

  // Keyed on the acting user, so switching user starts from a clean state (no open drawer carried over).
  return <InformationTypesRegister key={user.id} initialTypes={types} levels={levels} frameworkChoices={frameworkChoices} canCurate={canCurate} />;
}

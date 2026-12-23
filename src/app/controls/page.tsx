import { getActingUser } from "@/lib/acting-user";
import { ControlLibraryWorkbench } from "./ControlLibraryWorkbench";
import { loadControlLibraryView } from "./library-data";
import { accessState } from "@/components/access/access-state";

/**
 * The Control Library for every signed-in role (PRD 0001 F-CL, #169), as design proposal A "Workbench" in the
 * Home look (issue #313): each Control with its scoping, Control Owner, Organization status and the Requirements
 * it satisfies. A Draft Framework is invisible to anyone but a Compliance Manager or an Admin, who also get the
 * edit actions (New Control, Edit, bulk Assign owner); New Control opens `/controls/new` (#412); Edit opens the Control's own editor (#314).
 * `loadControlLibraryView` reads everything in one snapshot. `/controls#<code>` opens that Control's drawer.
 */
export default async function ControlLibraryReadPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "controls", state: "no-user" });
  }

  const view = await loadControlLibraryView(user);

  // Keyed on the acting user, so switching user starts from a clean state: no filter, selection or open Control carried over.
  return <ControlLibraryWorkbench key={user.id} view={view} />;
}

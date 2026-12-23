import { redirect } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadCheckUpList } from "@/lib/check-up-list";
import { accessState } from "@/components/access/access-state";

/**
 * "Your Check-ups" (PRD 0001 F-IA.4, #155; list and detail since #506). The layout draws the list; this opens its first
 * Check-up beside it, at that Check-up's own URL, so that answering it never swaps the one on screen.
 */
export default async function CheckUpsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "check-ups", state: "no-user" });
  }

  const { rows } = await loadCheckUpList(user);
  if (rows.length > 0) redirect(`/check-ups/${rows[0].id}`);

  return <p className="hc-empty">Nothing selected.</p>;
}

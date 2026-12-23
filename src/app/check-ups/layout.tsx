import { getActingUser } from "@/lib/acting-user";
import { loadCheckUpList } from "@/lib/check-up-list";
import { CheckUpsShell } from "./CheckUpsShell";

/**
 * The list beside the Check-up pages (#506). It only lists what the acting user may see (`loadCheckUpList`); whether the
 * Check-up opened beside it may be read is the page's own decision. With no acting user the page's refusal stands alone.
 */
export default async function CheckUpsLayout({ children }: { children: React.ReactNode }) {
  const user = await getActingUser();
  if (!user) return <>{children}</>;
  const list = await loadCheckUpList(user);
  // Keyed on the acting user, so switching user starts from a clean state.
  return (
    <CheckUpsShell key={user.id} list={list}>
      {children}
    </CheckUpsShell>
  );
}

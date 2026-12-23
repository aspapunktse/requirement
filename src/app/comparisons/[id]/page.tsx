import { getActingUser } from "@/lib/acting-user";
import { ComparisonPage } from "../ComparisonPage";
import { accessState } from "@/components/access/access-state";

/**
 * One Comparison (#373), under Systems in the navigation. `GET /api/comparisons/[id]` supplies everything the client component
 * shows and answers 404 for a Comparison the acting user can't see; this page only passes the id and who is acting.
 */
export default async function ComparisonRoute({ params }: PageProps<"/comparisons/[id]">) {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "comparisons", state: "no-user" });
  }

  const { id } = await params;
  // Keyed on the acting user and the Comparison, so a switch starts from a clean page.
  // The API answers 404 for a Comparison that is missing and for one the reader can't see; the client shows this for both.
  const unavailable = await accessState({ page: "comparisons", state: "unavailable", user, thing: "Comparison", title: "Comparison not found", back: { href: "/comparisons", label: "Comparisons" } });
  return <ComparisonPage key={`${user.id}:${id}`} id={id} userId={user.id} role={user.role} unavailable={unavailable} />;
}

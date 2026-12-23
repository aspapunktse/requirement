import { accessState } from "@/components/access/access-state";
import { getActingUser } from "@/lib/acting-user";

/**
 * Every `notFound()` and unmatched address (#506). The status stays 404. A page calls `notFound()` for a record that is missing and for
 * one the reader may not see, so this says the one answer for both and names nobody.
 */
export default async function NotFound() {
  return accessState({ page: "not-found", state: "unavailable", user: await getActingUser(), thing: "page" });
}

import { getActingUser } from "@/lib/acting-user";
import { homeView } from "./home-view";
import { HomeCommandCenter } from "./HomeCommandCenter";
import { caseDeskView } from "./case-desk-view";
import { CaseDesk } from "./CaseDesk";
import { HomeLayoutSwitch } from "./HomeLayoutSwitch";
import { newHomeChosen } from "@/lib/home-layout-server";
import { accessState } from "@/components/access/access-state";

/**
 * Role-differentiated landing page, the "command center" (design proposal A, issue #226): a greeting with
 * the "your move" ring, headline figures that filter the task list, one task list grouped by urgency
 * beside the role's picture, the shortcuts and recent activity, and a Ctrl+K palette. Everything is built
 * server-side by `homeView`; `HomeCommandCenter` only adds the interactions. Earlier: the plain
 * DashboardCard grid (#54), the document-brief redesign (#57); why it lives at /home rather than /: #59.
 * A browser that chose it gets the new Home, "Case desk" (#721), here instead.
 */
export default async function HomePage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "home", state: "no-user" });
  }

  // Keyed on the acting user, so switching user starts from a clean state: no tab, filter or sort carried over.
  if (await newHomeChosen()) return <CaseDesk key={user.id} view={await caseDeskView(user)} />;

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1320px] justify-end px-5 pt-2">
        <HomeLayoutSwitch toNew />
      </div>
      <HomeCommandCenter key={user.id} view={await homeView(user)} />
    </>
  );
}

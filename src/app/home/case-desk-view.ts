import type { UserRole } from "@prisma/client";
import { homeView } from "./home-view";
import { caseDeskExtraTasks } from "./case-desk-extras";
import type { HomeView } from "@/components/home-types";

/** What the new Home shows (#721): today's Home data, plus its own two tasks. */
export async function caseDeskView(user: { id: string; name: string; role: UserRole }, now = new Date()): Promise<HomeView> {
  const [view, extras] = await Promise.all([homeView(user, now), caseDeskExtraTasks(user, now)]);
  const replaced = new Set(extras.map((task) => task.id));
  return { ...view, tasks: [...view.tasks.filter((task) => !replaced.has(task.id)), ...extras] };
}

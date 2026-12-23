import { getActingUser } from "@/lib/acting-user";
import { loadActivityChoices, listProcessingActivitiesForSystem, readProcessingActivityFor } from "@/lib/processing-activities";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import "@/app/home/home.css";
import "@/app/systems/processing-activities/processing.css";
import { SystemProcessing } from "../SystemProcessing";
import { accessState } from "@/components/access/access-state";

/**
 * A System's personal data (#648, design proposal C): the Processing Activities linked to it and their decisions, with the one in
 * `?selected=` open beside them, and declaring a new activity with this System already linked. It sits under the System, with no
 * main-navigation item. A System that doesn't exist or can't be seen reads the same.
 */
export default async function SystemProcessingPage({ params, searchParams }: PageProps<"/systems/[id]/processing">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "system-processing", state: "no-user" });

  const system = await prisma.system.findFirst({ where: { AND: [{ id }, await visibleSystemsWhere(user)] }, select: { id: true, name: true, owner: { select: { name: true } } } });
  const activities = system ? await listProcessingActivitiesForSystem(user, id) : null;
  if (!system || !activities) {
    return accessState({ page: "system-processing", state: "unavailable", user, thing: "System", title: "System not found", back: { href: "/systems", label: "Back to the Systems list" } });
  }

  const requested = (await searchParams).selected;
  const selected = typeof requested === "string" && activities.some((activity) => activity.id === requested) ? await readProcessingActivityFor(user, requested) : null;
  const choices = await loadActivityChoices(user);
  return (
    <SystemProcessing
      key={`${user.id}:${system.id}`}
      system={{ id: system.id, name: system.name, ownerName: system.owner.name }}
      activities={activities}
      selected={selected}
      choices={choices}
      currentUserId={user.id}
    />
  );
}

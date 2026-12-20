import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadActivityChoices, listProcessingActivitiesForSystem, readProcessingActivityFor } from "@/lib/processing-activities";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import "@/app/home/home.css";
import "@/app/systems/processing-activities/processing.css";
import { SystemProcessing } from "../SystemProcessing";

/**
 * A System's personal data (#648, design proposal C): the Processing Activities linked to it and their decisions, with the one in
 * `?selected=` open beside them, and declaring a new activity with this System already linked. It sits under the System, with no
 * main-navigation item. A System that doesn't exist or can't be seen reads the same.
 */
export default async function SystemProcessingPage({ params, searchParams }: PageProps<"/systems/[id]/processing">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const system = await prisma.system.findFirst({ where: { AND: [{ id }, await visibleSystemsWhere(user)] }, select: { id: true, name: true, owner: { select: { name: true } } } });
  const activities = system ? await listProcessingActivitiesForSystem(user, id) : null;
  if (!system || !activities) {
    return (
      <div className="hc">
        <div className="hc-card hc-done" role="status">
          <h1 className="text-xl font-semibold">System not found</h1>
          <p>
            It doesn&apos;t exist, or you can&apos;t see it. <Link href="/systems">Back to the Systems list</Link>
          </p>
        </div>
      </div>
    );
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

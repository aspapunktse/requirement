import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { buttonClassName } from "@/components/ui/Button";
import { prisma } from "@/lib/prisma";
import { listProcessingActivities, readPrivacyReviewGroupId } from "@/lib/processing-activities";
import { StatusChip } from "@/components/ui/StatusChip";
import { NO_PRIVACY_GROUP_TEXT, STATE_LABELS, STATE_TONES } from "@/lib/processing-activity-rules";

/**
 * The processing register (#646, slice 1): the Processing Activities the acting User may read. Minimal for now; the full register
 * follows the picked design (#648). It sits under Systems and has no main-navigation item of its own.
 */
export default async function ProcessingActivitiesPage({ searchParams }: PageProps<"/systems/processing-activities">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const handed = (await searchParams).saved === "handed";
  const activities = await listProcessingActivities(user);
  const groupId = await readPrivacyReviewGroupId(prisma);
  const group = groupId ? await prisma.reviewGroup.findUnique({ where: { id: groupId }, select: { name: true } }) : null;

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl">Processing Activities</h1>
        <Link href="/systems/processing-activities/new" className={buttonClassName("primary")}>
          New Processing Activity
        </Link>
      </div>
      {handed && (
        <p role="status" className="mb-3 text-sm text-rg-success">
          Saved. The activity now belongs to someone else, so it is no longer in your list.
        </p>
      )}
      <p className="mb-2 text-sm text-rg-muted">
        Each activity says why personal data is processed, by whom, where and for how long. You see the activities you own, those that use a System you own
        {user.role === "ADMIN" ? "" : ", and all of them if you are in the Privacy Review Group"}.
      </p>
      <p className="mb-5 text-sm text-rg-muted" data-testid="privacy-group-status">
        {group ? `Privacy Review Group: ${group.name}.` : NO_PRIVACY_GROUP_TEXT}
      </p>
      {activities.length === 0 ? (
        <p className="text-rg-muted">There are no Processing Activities you can see.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {activities.map((activity) => (
            <li key={activity.id} className="rounded-2xl border border-rg-line bg-rg-surface p-4">
              <Link href={`/systems/processing-activities/${activity.id}`} className="font-semibold text-rg-ink">
                {activity.name}
              </Link>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <StatusChip tone={STATE_TONES[activity.state]}>{STATE_LABELS[activity.state]}</StatusChip>
                {activity.canDecide && <span className="text-rg-ink">Waiting on you</span>}
              </p>
              <p className="text-sm text-rg-muted">
                Owner {activity.ownerName} · {activity.systemCount} System{activity.systemCount === 1 ? "" : "s"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

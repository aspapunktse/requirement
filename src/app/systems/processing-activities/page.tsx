import { getActingUser } from "@/lib/acting-user";
import { loadActivityAccess, listProcessingActivities, readPrivacyReviewGroupId, readProcessingActivity } from "@/lib/processing-activities";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import "@/app/home/home.css";
import "./processing.css";
import { ProcessingRegister } from "./ProcessingRegister";
import { accessState } from "@/components/access/access-state";

/**
 * The processing register (#646, #648; design proposal A): the Processing Activities the acting User may read, in lanes by state, with
 * the one in `?selected=` open beside them. An activity the User may not read is simply not selected, as if it did not exist. It sits
 * under Systems and has no main-navigation item of its own.
 */
export default async function ProcessingActivitiesPage({ searchParams }: PageProps<"/systems/processing-activities">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "processing-activities", state: "no-user" });

  const params = await searchParams;
  const requested = typeof params.selected === "string" ? params.selected : null;
  const activities = await listProcessingActivities(user);
  const { selected, groupName, isMember } = await prisma.$transaction(async (tx) => {
    const known = requested !== null && activities.some((activity) => activity.id === requested);
    const groupId = await readPrivacyReviewGroupId(tx);
    const group = groupId ? await tx.reviewGroup.findUnique({ where: { id: groupId }, select: { name: true } }) : null;
    return {
      selected: known ? await readProcessingActivity(tx, user, requested) : null,
      groupName: group?.name ?? null,
      isMember: (await loadActivityAccess(tx, user)).isPrivacyMember,
    };
  }, READ_SNAPSHOT);

  return (
    <ProcessingRegister
      key={user.id}
      activities={activities}
      selected={selected}
      selectedId={selected?.id ?? null}
      groupName={groupName}
      isMember={isMember}
      handed={params.saved === "handed"}
    />
  );
}

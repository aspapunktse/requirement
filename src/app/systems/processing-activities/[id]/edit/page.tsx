import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadActivityChoices, readProcessingActivityFor } from "@/lib/processing-activities";
import { prisma } from "@/lib/prisma";
import { ProcessingActivityForm } from "../../ProcessingActivityForm";
import { accessState } from "@/components/access/access-state";

/** Edits a Processing Activity (#646). Only who may change it opens the form; a reader who may not edit sees "not found". */
export default async function EditProcessingActivityPage({ params }: PageProps<"/systems/processing-activities/[id]/edit">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "processing-activities", state: "no-user" });
  const activity = await readProcessingActivityFor(user, (await params).id);
  if (!activity || !activity.canEdit) notFound();

  const choices = await loadActivityChoices(user);
  // Keep what is already on the activity selectable: a deactivated owner and a retired Vendor aren't offered for new links.
  const retiredLinked = activity.vendors.filter((vendor) => vendor.retired && !choices.vendors.some((choice) => choice.id === vendor.id));
  const transferVendorIds = activity.transfers.flatMap((transfer) => (transfer.vendorId && !choices.vendors.some((choice) => choice.id === transfer.vendorId) ? [transfer.vendorId] : []));
  const transferVendors = transferVendorIds.length > 0 ? await prisma.vendor.findMany({ where: { id: { in: transferVendorIds } }, select: { id: true, name: true } }) : [];
  const vendors = [...choices.vendors, ...retiredLinked.map((vendor) => ({ id: vendor.id, name: `${vendor.name} (retired)` })), ...transferVendors.filter((vendor) => !retiredLinked.some((linked) => linked.id === vendor.id)).map((vendor) => ({ id: vendor.id, name: `${vendor.name} (retired)` }))];
  const users = choices.users.some((choice) => choice.id === activity.owner.id) ? choices.users : [...choices.users, { id: activity.owner.id, name: `${activity.owner.name} (deactivated)` }];

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">Edit {activity.name}</h1>
      <ProcessingActivityForm
        key={activity.updatedAt}
        choices={{ ...choices, vendors, users }}
        currentUserId={user.id}
        activity={{
          id: activity.id,
          name: activity.name,
          purpose: activity.purpose,
          ownerId: activity.owner.id,
          categoriesOfPeople: activity.categoriesOfPeople,
          retention: activity.retention,
          recipients: activity.recipients,
          systemIds: activity.systems.map((system) => system.id),
          informationTypeIds: activity.informationTypes.map((type) => type.id),
          vendorIds: activity.vendors.map((vendor) => vendor.id),
          transfers: activity.transfers.map((transfer) => ({ country: transfer.country, safeguard: transfer.safeguard, vendorId: transfer.vendorId, note: transfer.note })),
        }}
      />
    </div>
  );
}

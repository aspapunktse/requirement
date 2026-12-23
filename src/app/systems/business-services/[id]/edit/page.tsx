import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadServiceChoices, readBusinessServiceFor } from "@/lib/business-services";
import { BusinessServiceForm } from "../../BusinessServiceForm";
import { accessState } from "@/components/access/access-state";

/** Edits a Business Service (#650). Only who may change it opens the form; a reader who may not edit sees "not found". */
export default async function EditBusinessServicePage({ params }: PageProps<"/systems/business-services/[id]/edit">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "business-services", state: "no-user" });
  const service = await readBusinessServiceFor(user, (await params).id);
  if (!service || !service.canEdit) notFound();

  const choices = await loadServiceChoices(user);
  // Keep what is already on the service selectable: a retired Vendor and a deactivated owner aren't offered for new links.
  const missingVendors = service.vendors.filter((entry) => !choices.vendors.some((choice) => choice.id === entry.vendorId));
  const vendors = [...choices.vendors, ...missingVendors.map((entry) => ({ id: entry.vendorId, name: `${entry.name} (retired)` }))];
  const users = choices.users.some((choice) => choice.id === service.owner.id) ? choices.users : [...choices.users, { id: service.owner.id, name: `${service.owner.name} (deactivated)` }];

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">Edit {service.name}</h1>
      <BusinessServiceForm
        key={service.updatedAt}
        choices={{ systems: choices.systems, vendors, users }}
        currentUserId={user.id}
        service={{
          id: service.id,
          name: service.name,
          summary: service.summary,
          ownerId: service.owner.id,
          recoveryTimeHours: service.recoveryTimeHours,
          recoveryPointMinutes: service.recoveryPointMinutes,
          tier: service.tier,
          maxOutageHours: service.maxOutageHours,
          impact: { financial: service.impact.financial, legal: service.impact.legal, safety: service.impact.safety, reputation: service.impact.reputation, note: service.impact.note },
          systems: service.systems.map((entry) => ({ systemId: entry.systemId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })),
          vendors: service.vendors.map((entry) => ({ vendorId: entry.vendorId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })),
        }}
      />
    </div>
  );
}

import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { listBusinessServices } from "@/lib/business-services";
import { TIER_LABELS } from "@/lib/business-service-rules";
import { buttonClassName } from "@/components/ui/Button";

/**
 * The Business Service register (#650, slice 1 of #558): the services the acting User may read. It sits under Systems and has no
 * main-navigation item of its own (product-owner decision on #649). The full UI follows the picked design in slice 3 (#652).
 */
export default async function BusinessServicesPage({ searchParams }: PageProps<"/systems/business-services">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const handed = (await searchParams).saved === "handed";
  const services = await listBusinessServices(user);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl">Business Services</h1>
        <Link href="/systems/business-services/new" className={buttonClassName("primary")}>
          New Business Service
        </Link>
      </div>
      {handed && (
        <p role="status" className="mb-3 text-sm text-rg-muted">
          The service is saved. It is no longer in your list: you are no longer its owner.
        </p>
      )}
      <p className="mb-4 text-sm text-rg-muted">What the Organization delivers, who owns it and which Systems and Vendors it needs to recover. These are not Control Inheritance.</p>
      {services.length === 0 ? (
        <p className="text-rg-muted">No Business Services you may read yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-rg-line text-rg-muted">
              <th className="py-2 pr-3">Service</th>
              <th className="py-2 pr-3">Owner</th>
              <th className="py-2 pr-3">Tier</th>
              <th className="py-2 pr-3">Recovery time</th>
              <th className="py-2 pr-3">Recovery point</th>
              <th className="py-2 pr-3">Primary System</th>
              <th className="py-2">Dependencies</th>
            </tr>
          </thead>
          <tbody>
            {services.map((service) => (
              <tr key={service.id} className="border-b border-rg-line">
                <td className="py-2 pr-3">
                  <Link href={`/systems/business-services/${service.id}`} className="font-semibold">
                    {service.name}
                  </Link>
                </td>
                <td className="py-2 pr-3">{service.ownerName}</td>
                <td className="py-2 pr-3">{TIER_LABELS[service.tier]}</td>
                <td className="py-2 pr-3">{service.recoveryTimeHours} h</td>
                <td className="py-2 pr-3">{service.recoveryPointMinutes} min</td>
                <td className="py-2 pr-3">{service.primarySystemName ?? (service.hasPrimary ? "A System you can't see" : "No primary System")}</td>
                <td className="py-2">
                  {service.systemCount + service.hiddenSystemCount} Systems, {service.vendorCount} Vendors
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

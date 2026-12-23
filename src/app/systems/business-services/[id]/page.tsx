import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readBusinessServiceFor } from "@/lib/business-services";
import { readRecoveryFor } from "@/lib/business-service-recovery";
import { loadServiceRegister } from "@/lib/business-service-register";
import { ServicePanel } from "../ServicePanel";
import "@/app/home/home.css";
import "../continuity.css";
import { accessState } from "@/components/access/access-state";

/**
 * One Business Service (#650, #652): the record, its plan and its exercises stacked on one page (the register shows them one at a time
 * beside the table). One the acting User may not read is a 404.
 */
export default async function BusinessServicePage({ params }: PageProps<"/systems/business-services/[id]">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "business-services", state: "no-user" });
  const { id } = await params;
  const service = await readBusinessServiceFor(user, id);
  if (!service) notFound();
  const recovery = await readRecoveryFor(user, service.id);
  if (!recovery) notFound();
  const register = await loadServiceRegister(user);
  const item = register.items.find((entry) => entry.id === service.id);

  return (
    <div className="hc bc">
      <p>
        <Link href="/systems/business-services">Business Services</Link>
      </p>
      <section className="hc-card">
        <div className="hc-card-b">
          <ServicePanel service={service} recovery={recovery} testState={item?.state ?? "NEVER"} fullPage />
        </div>
      </section>
    </div>
  );
}

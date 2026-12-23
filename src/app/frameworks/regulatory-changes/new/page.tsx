import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadRegulatoryChangeChoices } from "@/lib/regulatory-changes";
import { RegulatoryChangeForm } from "../RegulatoryChangeForm";
import "@/app/home/home.css";
import "../regulatory-changes.css";

/** A new Regulatory Change (#630). Only who may record one on some Framework gets the form. */
export default async function NewRegulatoryChangePage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const { frameworks } = await loadRegulatoryChangeChoices(user);
  if (frameworks.length === 0) notFound();
  return (
    <div className="hc rc rc-single">
      <p className="rc-muted">
        <Link href="/frameworks/regulatory-changes">Regulatory changes</Link>
      </p>
      <h1>Record a regulatory change</h1>
      <section className="hc-card">
        <div className="hc-card-b">
          <RegulatoryChangeForm key={user.id} frameworks={frameworks} currentUserId={user.id} />
        </div>
      </section>
    </div>
  );
}

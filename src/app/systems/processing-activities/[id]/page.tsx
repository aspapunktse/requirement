import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readProcessingActivityFor } from "@/lib/processing-activities";
import "@/app/home/home.css";
import "../processing.css";
import { ActivityPanel } from "../ActivityPanel";
import { accessState } from "@/components/access/access-state";

/** One Processing Activity (#646, #648): the full record. One the acting User may not read is a 404, as if it didn't exist. */
export default async function ProcessingActivityPage({ params }: PageProps<"/systems/processing-activities/[id]">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "processing-activities", state: "no-user" });
  const activity = await readProcessingActivityFor(user, (await params).id);
  if (!activity) notFound();

  return (
    <div className="hc pa">
      <p>
        <Link href="/systems/processing-activities">Processing register</Link>
      </p>
      <section className="hc-card" aria-label="Processing Activity">
        <div className="hc-card-b">
          <ActivityPanel activity={activity} fullPage />
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadUseCaseDetail } from "@/lib/ai-use-case-register";
import { UseCaseDetail } from "../UseCaseDetail";
import "@/app/home/home.css";
import "../ai-use-cases.css";

/** One AI Use Case on its own page (where My tasks links). One whose System the acting User can't see is a 404. */
export default async function AiUseCasePage({ params }: PageProps<"/systems/ai-use-cases/[id]">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const data = await loadUseCaseDetail(user, (await params).id);
  if (!data) notFound();

  return (
    <div className="hc ai ai-single" data-page-id="AI_USE_CASE">
      <p>
        <Link href="/systems/ai-use-cases">AI use cases</Link>
      </p>
      <section className="hc-card">
        <div className="hc-card-b">
          <UseCaseDetail key={data.useCase.id} data={data} fullPage />
        </div>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/HomeGraphics";
import type { HomeIconKey } from "@/components/home-types";
import { getActingUser } from "@/lib/acting-user";
import { loadHelpCatalog } from "./help-content";
import { HelpGuideList } from "./HelpGuideList";

export const metadata: Metadata = { title: "Help · ISMS" };

const ENTRY_POINTS: { title: string; href: string; description: string; icon: HomeIconKey }[] = [
  { title: "How it works", href: "/help/how-it-works/system-lifecycle", description: "Follow a System from classification and evaluation through authorization and ongoing compliance.", icon: "layers" },
  { title: "Task guides", href: "/help/tasks", description: "Find step-by-step guides for onboarding Systems, managing compliance, and following up audit findings.", icon: "checkup" },
  { title: "Role guides", href: "/help/roles", description: "Find your app role or assigned responsibility, where work appears, and who acts next.", icon: "stack" },
];

const COMMON_TASKS = [
  "/help/tasks/create-system",
  "/help/tasks/compare-candidates",
  "/help/tasks/run-risk-analysis",
  "/help/tasks/answer-check-up",
];

const ROLE_SHORTCUTS = [
  "/help/roles/compliance-manager",
  "/help/roles/internal-auditor",
  "/help/roles/risk-owner",
  "/help/roles/admin",
];

export default async function HelpPage() {
  if (!(await getActingUser())) redirect("/");

  const catalog = await loadHelpCatalog();
  const byHref = new Map(catalog.flatMap(({ groups }) => groups.flatMap(({ guides }) => guides.map((guide) => [guide.href, guide] as const))));
  const shortcuts = (hrefs: string[]) => hrefs.flatMap((href) => byHref.get(href) ?? []);

  return (
    <main className="hc help-page">
      <header className="hc-hero help-hero">
        <h1>Help</h1>
        <ol aria-label="The life of a System" className="help-lifecycle">
          {["Classify", "Assess", "Authorize", "Maintain"].map((stage) => <li key={stage}>{stage}</li>)}
        </ol>
      </header>
      <div className="help-entries">
        {ENTRY_POINTS.map(({ title, href, description, icon }) => (
          <Link key={href} href={href} className="hc-card help-entry">
            <span className="help-entry-icon"><Icon name={icon} size={21} /></span>
            <span className="help-entry-arrow"><Icon name="arrow" /></span>
            <h2>{title}</h2>
            <p>{description}</p>
          </Link>
        ))}
      </div>
      <div className="help-shortcuts">
        <HelpGuideList title="Common tasks" guides={shortcuts(COMMON_TASKS)} />
        <HelpGuideList title="Find your role" guides={shortcuts(ROLE_SHORTCUTS)} />
      </div>
    </main>
  );
}

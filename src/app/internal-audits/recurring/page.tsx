import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { canReadInternalAudits, canWriteInternalAudits } from "@/lib/internal-audit-rules";
import { listSystemFilterOptions } from "@/lib/internal-audits";
import { listRecurringTemplates } from "@/lib/recurring-audits";
import { RecurringAuditsManager, type TemplateControl } from "./RecurringAuditsManager";

const codeCollator = new Intl.Collator("en", { numeric: true });

/**
 * Recurring Internal Audits (#475): the templates the daily schedule makes draft Internal Audits from. Whoever reads Internal Audits
 * sees them; only the Internal Auditor creates, changes, pauses and deletes one.
 */
export default async function RecurringInternalAuditsPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (!canReadInternalAudits(user)) {
    return <p className="p-6 text-rg-muted">Recurring Internal Audits are not available to your role.</p>;
  }

  const [templates, options, controls] = await Promise.all([
    listRecurringTemplates(),
    listSystemFilterOptions(),
    prisma.control.findMany({ select: { id: true, code: true, title: true, category: true } }),
  ]);
  const sorted: TemplateControl[] = controls.sort((a, b) => codeCollator.compare(a.code, b.code));

  // Keyed on the acting user, so switching user starts from a clean state.
  return <RecurringAuditsManager key={user.id} initialTemplates={templates} controls={sorted} options={options} canWrite={canWriteInternalAudits(user)} />;
}

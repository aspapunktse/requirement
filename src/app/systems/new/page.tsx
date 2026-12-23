import { getActingUser } from "@/lib/acting-user";
import { OnboardingInterview } from "./OnboardingInterview";
import { canCreateSystem } from "@/lib/system-permissions";
import { readInterviewContext } from "@/lib/comparison";
import "@/app/home/home.css";
import "./onboarding.css";
import { accessState } from "@/components/access/access-state";

/**
 * The onboarding interview. `?comparison=<id>` (from a Comparison's Add Candidate, #374) carries the Comparison along: the new
 * System becomes its Candidate when it is created. It is refused here, with the reason, when the Comparison is hidden or can't take
 * the acting user's Candidate, or when "Staged evaluation for new Systems" is off (the new System would not be staged).
 */
export default async function NewSystemPage({ searchParams }: { searchParams: Promise<{ comparison?: string | string[] }> }) {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "system-new", state: "no-user" });
  }

  if (!canCreateSystem(user)) {
    return accessState({ page: "system-new", state: "role", user, path: "/systems/new" });
  }

  const { comparison: requested } = await searchParams;
  const comparisonId = Array.isArray(requested) ? requested[0] : requested;
  if (comparisonId) {
    const context = await readInterviewContext(user, comparisonId);
    if (!context.ok) {
      return context.status === 404
        ? accessState({ page: "comparisons", state: "unavailable", user, thing: "Comparison", title: "Comparison not found", back: { href: "/comparisons", label: "Comparisons" } })
        : accessState({ page: "comparisons", state: "closed", user, path: `/systems/new?comparison=${comparisonId}`, title: "This Comparison can't take a new Candidate", text: context.error, back: { href: `/comparisons/${comparisonId}`, label: "The Comparison" } });
    }
    return <OnboardingInterview userId={user.id} comparison={{ ...context.comparison, candidates: context.candidates }} />;
  }

  return <OnboardingInterview userId={user.id} />;
}

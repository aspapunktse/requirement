import type { UserRole } from "@prisma/client";
import { Suspense } from "react";
import { loadUseCaseDetail } from "@/lib/ai-use-case-register";
import { UseCaseDetail } from "./UseCaseDetail";

type Actor = { id: string; role: UserRole };

/** Loads the selected use case for the register's panel or the System view (#656). */
export async function UseCaseDetailPanel({ user, useCaseId }: { user: Actor; useCaseId: string }) {
  let data;
  try {
    data = await loadUseCaseDetail(user, useCaseId);
  } catch (error) {
    console.error(error);
    return (
      <p role="alert" className="ai-err">
        Could not load this AI use case. Reload the page to try again.
      </p>
    );
  }
  if (!data) return <p className="hc-empty">This AI use case isn&apos;t available.</p>;
  return <UseCaseDetail key={useCaseId} data={data} />;
}

/** The selected use case loaded on demand, or the hint when none is selected. */
export function selectedDetail(user: Actor, selected: string | null, hint: string) {
  if (!selected) return <p className="hc-empty">{hint}</p>;
  return (
    <Suspense
      key={`${user.id}:${selected}`}
      fallback={
        <p role="status" className="ai-muted">
          Loading the AI use case…
        </p>
      }
    >
      <UseCaseDetailPanel user={user} useCaseId={selected} />
    </Suspense>
  );
}

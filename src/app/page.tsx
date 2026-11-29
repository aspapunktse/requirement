import { redirect } from "next/navigation";
import { getActingUser, isDevAuthStubEnabled } from "@/lib/acting-user";
import { RoleChecker } from "@/components/RoleChecker";
import { AUTH_ERROR_CODES, isEntraConfigured, type AuthErrorCode } from "@/lib/entra-auth";

const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  failed: "Sign-in did not complete. Try again.",
  deactivated: "Your account is deactivated. Contact an Admin if you think this is a mistake.",
  "email-clash": "Your email is already linked to a different Microsoft account. Contact an Admin.",
  unavailable: "Sign-in is not available right now.",
};

/**
 * The dev-stub-gated "start here" page: picks who to act as, then lands on
 * /home (the real role-scoped dashboard, see #57). A stand-in for a future
 * real login page — see #59 and #64. Once an acting user is already set, this
 * redirects straight to /home rather than showing the picker again.
 */
export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await getActingUser();
  if (user) {
    redirect("/home");
  }

  if (!isDevAuthStubEnabled()) {
    const rawError = (await searchParams).authError;
    const error = AUTH_ERROR_CODES.find((code) => code === rawError);
    if (!isEntraConfigured()) {
      return (
        <main className="mx-auto max-w-xl px-4 py-16 sm:py-24">
          <p className="ems-mono-label mb-4 text-ems-ink-3">{"// Sign-in unavailable"}</p>
          <h1 className="font-sans! text-3xl">Sign in to continue</h1>
          <p className="mt-3 text-ems-ink-3">No authentication is configured yet.</p>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-xl px-4 py-16 sm:py-24">
        <p className="ems-mono-label mb-4 text-ems-ink-3">{"// Sign in · Requirement & Risk Onboarding"}</p>
        <h1 className="font-sans! text-3xl">Sign in to continue</h1>
        {error && (
          <p role="alert" className="mt-4 rounded-[10px] border border-rg-line bg-rg-surface px-3 py-2 text-ems-ink-2">
            {AUTH_ERROR_MESSAGES[error]}
          </p>
        )}
        {/* A plain link, not next/link: sign-in redirects off-site and must never be prefetched. */}
        <a
          href="/api/auth/sign-in"
          className="mt-6 inline-flex items-center rounded-[10px] bg-rg-accent px-4 py-2 text-sm font-semibold text-rg-on-accent hover:opacity-90"
        >
          Sign in with Microsoft
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-16 sm:py-24">
      <p className="ems-mono-label mb-4 text-ems-ink-3">{"// Dev sign-in · Requirement & Risk Onboarding"}</p>
      <h1 className="font-sans! text-3xl">Sign in to continue</h1>
      <p className="mt-3 mb-8 text-ems-ink-2">
        Pick the user you want to act as. You will only see pages relevant to that user&apos;s role.
      </p>
      <RoleChecker />
    </main>
  );
}

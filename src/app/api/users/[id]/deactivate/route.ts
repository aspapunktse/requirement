import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { deactivateUserInTransaction } from "@/lib/user-deactivation";
import { listUsersWithHoldings } from "@/lib/user-admin";

/**
 * Deactivates a User (#365). Admin only. Never refused because of what the User holds; refused only for an unknown User (404) and
 * for the last active Admin (409), and then nothing changes. Calling it for a User who is already deactivated changes nothing.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/users/[id]/deactivate">) {
  const auth = await authorize(request, ["ADMIN"]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const result = await deactivateUserInTransaction(id, auth.user.id, { source: "admin" });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const user = (await listUsersWithHoldings(id))[0];
  return NextResponse.json({ user, changed: result.changed, removedReviewGroups: result.removedReviewGroups });
}

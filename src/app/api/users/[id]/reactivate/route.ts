import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { reactivateUserInTransaction } from "@/lib/user-deactivation";
import { listUsersWithHoldings } from "@/lib/user-admin";

/** Reactivates a deactivated User (#365). Admin only. They come back with their old role; nothing handed over comes back. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/users/[id]/reactivate">) {
  const auth = await authorize(request, ["ADMIN"]);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const result = await reactivateUserInTransaction(id, auth.user.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const user = (await listUsersWithHoldings(id))[0];
  return NextResponse.json({ user, changed: result.changed });
}

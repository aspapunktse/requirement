import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { getWaiverApproval } from "@/lib/waiver-approvals";

/** One Waiver Approval (#603), read-only: for anyone who can see its System, 404 otherwise (a missing record and a hidden one look alike). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/waiver-approvals/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const waiverApproval = await getWaiverApproval(auth.user, id);
  if (!waiverApproval) return NextResponse.json({ error: "Waiver Approval not found" }, { status: 404 });
  return NextResponse.json({ waiverApproval });
}

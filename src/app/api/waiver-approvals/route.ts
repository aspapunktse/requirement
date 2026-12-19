import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadWaiverQueue } from "@/lib/waiver-approval-queue";

/**
 * The Waiver Approval queue (#606, slice 4 of #550), read-only: every Waiver Approval on a System the acting user may read, newest first,
 * with the Waived Assessments of those Systems that have no approval standing. Anyone signed in may call it; what comes back follows
 * System visibility, so a user who can't read a System gets nothing of it, not a record, a name or a count.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json(await loadWaiverQueue(auth.user));
}

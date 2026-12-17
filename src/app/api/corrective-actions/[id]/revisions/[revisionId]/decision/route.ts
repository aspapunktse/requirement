import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/api-authz";
import { checkUpResponseErrorResponse } from "@/lib/check-up-responses";
import { decideRevision } from "@/lib/corrective-action-revisions";

const bodySchema = z.object({ decision: z.enum(["VERIFIED", "RETURNED"]), reason: z.string().optional() }).strict();

/**
 * Decides a submitted revision of a Corrective Action (#588, slice 3 of #547): `decision` VERIFIED, or RETURNED with a required
 * `reason` (a reason on VERIFIED is optional). Only an Internal Auditor may: someone who can't read the action gets 404 (as for a missing one), its eligible assignee 403, and 401 without an acting user;
 * and never on a revision they submitted themselves (403). 404 if the action or revision isn't there, 409 if the revision was already
 * decided (the first valid decision wins) or the action isn't awaiting verification, 400 for a malformed body or a Return without a
 * reason. Verified is final. Writes the revision's decision, the action's status and a Change Event, and nothing else. Answers 200.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/corrective-actions/[id]/revisions/[revisionId]/decision">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, revisionId } = await ctx.params;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send a decision, VERIFIED or RETURNED, and a reason" }, { status: 400 });
  try {
    const result = await decideRevision(id, revisionId, auth.user, parsed.data.decision, parsed.data.reason ?? "");
    return NextResponse.json({ correctiveAction: result });
  } catch (error) {
    return checkUpResponseErrorResponse(error);
  }
}

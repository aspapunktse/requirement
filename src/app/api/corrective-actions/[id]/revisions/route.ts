import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/api-authz";
import { checkUpResponseErrorResponse } from "@/lib/check-up-responses";
import { submitRevision } from "@/lib/corrective-action-revisions";

const bodySchema = z
  .object({
    description: z.string(),
    references: z.array(z.object({ url: z.string(), note: z.string().nullish() }).strict()),
  })
  .strict();

/**
 * Submits a revision of a Corrective Action's fix (#588, slice 3 of #547). Body: `description` and `references` (each a `url`, an
 * http(s) address, and an optional `note`: a version or a remark; at least one). Only the action's current assignee, while still
 * eligible, may: an Internal Auditor gets 403 and anyone else who can't read the action 404, with no DB change (401 without an acting user). 400 for a malformed body, a blank description or
 * no usable reference, 404 if there is no such action, 409 if a revision already awaits verification or the action is Verified.
 * Writes the revision, its references, the action's status and a Change Event, and nothing else. Answers 201 with the revision.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/corrective-actions/[id]/revisions">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send a description and a list of evidence references" }, { status: 400 });
  try {
    const revision = await submitRevision(id, auth.user, parsed.data);
    return NextResponse.json({ revision }, { status: 201 });
  } catch (error) {
    return checkUpResponseErrorResponse(error);
  }
}

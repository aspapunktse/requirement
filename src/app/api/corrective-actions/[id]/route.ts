import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorize } from "@/lib/api-authz";
import { checkUpResponseErrorResponse } from "@/lib/check-up-responses";
import { updateCorrectiveAction, type CorrectiveActionChange } from "@/lib/corrective-actions";
import { parseCalendarDate } from "@/lib/internal-audit-rules";

const bodySchema = z
  .object({
    assigneeId: z.string().min(1).nullable().optional(),
    dueDate: z.string().nullable().optional(),
  })
  .strict()
  .refine((body) => body.assigneeId !== undefined || body.dueDate !== undefined, { message: "Send an assigneeId, a dueDate or both" });

/**
 * Assigns, reassigns or unassigns a Corrective Action and sets, changes or clears its due date (#587, slice 2 of #547).
 * Body: `assigneeId` (a User id, or null to unassign) and/or `dueDate` ("YYYY-MM-DD", or null to clear); a key left out is left
 * alone. Only an Internal Auditor may call it: every other role gets 403 with no DB change (401 without an acting user). 400 for
 * a malformed body, 404 if there is no such action, 400 if the assignee isn't eligible (active, can access the target, not an
 * Internal Auditor) or the due date is in the past. Writes the action row and nothing else. Answers 200 with the id, assignee and due date.
 */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/corrective-actions/[id]">) {
  const auth = await authorize(request, ["INTERNAL_AUDITOR"]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const raw = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  const change: CorrectiveActionChange = {};
  if (parsed.data.assigneeId !== undefined) change.assigneeId = parsed.data.assigneeId;
  if (parsed.data.dueDate !== undefined) {
    if (parsed.data.dueDate === null) {
      change.dueDate = null;
    } else {
      const date = parseCalendarDate(parsed.data.dueDate);
      if (!date) return NextResponse.json({ error: "The due date must be a date as YYYY-MM-DD" }, { status: 400 });
      change.dueDate = date;
    }
  }

  try {
    const correctiveAction = await updateCorrectiveAction(id, auth.user, change);
    return NextResponse.json({ correctiveAction });
  } catch (error) {
    return checkUpResponseErrorResponse(error);
  }
}

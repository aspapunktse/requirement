import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { checkUpResponseErrorResponse } from "@/lib/check-up-responses";
import { createCorrectiveAction } from "@/lib/corrective-actions";

/**
 * Creates the Corrective Action of an existing Nonconformity (#586, slice 1 of #547). Only an Internal
 * Auditor may call it; every other role, the Admin and the Compliance Manager included, gets 403 with no
 * DB change (401 without an acting user). 404 if there is no such Check-up, 409 if it isn't evaluated as a
 * Nonconformity or already has an action (a concurrent duplicate gets the 409 too). It works after the
 * Internal Audit has closed and writes the action row and nothing else. The request has no body: the
 * assignee defaults to the Check-up's recipient when eligible. Answers 201 with the action's id and assignee.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/check-ups/[id]/corrective-action">) {
  const auth = await authorize(request, ["INTERNAL_AUDITOR"]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  try {
    const action = await createCorrectiveAction(id, auth.user);
    return NextResponse.json({ correctiveAction: action }, { status: 201 });
  } catch (error) {
    return checkUpResponseErrorResponse(error);
  }
}

import { NextRequest } from "next/server";
import { getRenewal, putRenewal, systemTarget, systemWriteGuard } from "@/lib/evidence-renewal-routes";

type Ctx = RouteContext<"/api/systems/[id]/assessments/[controlId]/renewal">;

/**
 * A target's Evidence renewal setup (#576): the setup, its derived owner and problems, and for a Compliance Manager or an Admin
 * its history. Anyone who can see the target reads it; `PUT` enables, re-enables or edits it (Compliance Managers only).
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  return getRenewal(request, async (user) => ctx.params.then(({ id, controlId }) => systemTarget(user, id, controlId)));
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  return putRenewal(request, async (user) => ctx.params.then(({ id, controlId }) => systemTarget(user, id, controlId)), async (user) => systemWriteGuard(user, (await ctx.params).id));
}

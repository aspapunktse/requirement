import { NextRequest } from "next/server";
import { getRenewal, putRenewal, organizationTarget } from "@/lib/evidence-renewal-routes";

type Ctx = RouteContext<"/api/organization/controls/[controlId]/renewal">;

/**
 * A target's Evidence renewal setup (#576): the setup, its derived owner and problems, and for a Compliance Manager or an Admin
 * its history. Anyone who can see the target reads it; `PUT` enables, re-enables or edits it (Compliance Managers only).
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  return getRenewal(request, async () => ctx.params.then(({ controlId }) => organizationTarget(controlId)));
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  return putRenewal(request, async () => ctx.params.then(({ controlId }) => organizationTarget(controlId)));
}

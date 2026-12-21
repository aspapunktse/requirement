import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { readBusinessServiceFor, updateBusinessService } from "@/lib/business-services";
import { serviceUpdateSchema } from "@/lib/business-service-rules";

/** One Business Service (#650). A User who may not read it gets 404, as for an id that doesn't exist. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const service = await readBusinessServiceFor(auth.user, id);
  if (!service) return NextResponse.json({ error: "Business Service not found" }, { status: 404 });
  return NextResponse.json({ service });
}

/** Changes the fields sent. The owner, Risk Owners and Admins may; another reader gets 403, anyone else 404. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = serviceUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Business Service" }, { status: 400 });

  const result = await updateBusinessService(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ service: result.service, changed: result.changed, canRead: result.canRead });
}

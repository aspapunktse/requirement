import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { changeUpdateSchema } from "@/lib/regulatory-change-rules";
import { readRegulatoryChangeFor, updateRegulatoryChange } from "@/lib/regulatory-changes";

/** One Regulatory Change (#630). A User who may not read it gets 404, as for an id that doesn't exist. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const change = await readRegulatoryChangeFor(auth.user, id);
  if (!change) return NextResponse.json({ error: "Regulatory Change not found" }, { status: 404 });
  return NextResponse.json({ change });
}

/** Changes the fields sent on an open change (409 when closed). A reader who may not write gets 403, anyone else 404. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = changeUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Regulatory Change" }, { status: 400 });

  const result = await updateRegulatoryChange(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ change: result.change, changed: result.changed });
}

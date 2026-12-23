import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { versionLinkSchema } from "@/lib/regulatory-change-rules";
import { setRegulatoryChangeVersion, type ChangeWriteResult } from "@/lib/regulatory-changes";

const respond = (result: ChangeWriteResult) =>
  result.ok
    ? NextResponse.json({ change: result.change, changed: result.changed })
    : NextResponse.json({ error: result.error }, { status: result.status });

/** Links or replaces the Draft version that answers an open change that applies (#631). */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]/version">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = versionLinkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid version" }, { status: 400 });

  return respond(await setRegulatoryChangeVersion(auth.user, id, parsed.data.frameworkId));
}

/** Unlinks the answering version (#631). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]/version">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  return respond(await setRegulatoryChangeVersion(auth.user, id, null));
}

import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { changeCreateSchema } from "@/lib/regulatory-change-rules";
import { createRegulatoryChange, loadRegulatoryChanges } from "@/lib/regulatory-changes";

/** The Regulatory Changes the acting User may read (#630). */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { items } = await loadRegulatoryChanges(auth.user);
  return NextResponse.json({ changes: items });
}

/** Records a change. A Compliance Manager or the non-base Framework's Framework Owner may; anyone else gets 403. */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const parsed = changeCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Regulatory Change" }, { status: 400 });

  const result = await createRegulatoryChange(auth.user, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ change: result.change }, { status: 201 });
}

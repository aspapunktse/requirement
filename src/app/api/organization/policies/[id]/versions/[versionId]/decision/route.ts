import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decideVersion, decisionAccessRefusal } from "@/lib/organization-policy-approval";
import { decisionSchema } from "@/lib/organization-policy-rules";

type Ctx = { params: Promise<{ id: string; versionId: string }> };

/**
 * An Admin who did not submit the version decides it (#611): `{ decision: "APPROVE", revision: "MAJOR" | "MINOR", publishedOn? }`
 * approves it (it gets the next number and its dates), `{ decision: "SEND_BACK", reason }` returns it to draft. Anyone else gets
 * 403 and nothing changes. Of two concurrent decisions exactly one lands; the other gets 409.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refusal = decisionAccessRefusal(auth.user);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });

  const { id, versionId } = await params;
  const result = await decideVersion(auth.user, id, versionId, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ state: result.state, label: result.label });
}

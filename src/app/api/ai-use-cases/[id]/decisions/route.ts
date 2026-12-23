import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decideAiUseCase } from "@/lib/ai-use-cases";
import { useCaseDecisionSchema } from "@/lib/ai-use-case-rules";

/**
 * Records the AI Review Group's approval or rejection of an AI Use Case (#655). There is no route that edits or deletes a decision: they
 * are append-only. A User who can't see the System gets 404, a reader who may not decide gets 403, a use case already decided (or changed
 * since the decider looked) gets 409, and none of them changes anything.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/ai-use-cases/[id]/decisions">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = useCaseDecisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });

  const result = await decideAiUseCase(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ useCase: result.useCase }, { status: 201 });
}

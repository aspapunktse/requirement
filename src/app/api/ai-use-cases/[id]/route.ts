import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { readAiUseCaseFor, updateAiUseCase } from "@/lib/ai-use-cases";
import { useCaseUpdateSchema } from "@/lib/ai-use-case-rules";

/** One AI Use Case (#654). A User who can't see its System gets 404, as for an id that doesn't exist. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/ai-use-cases/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const useCase = await readAiUseCaseFor(auth.user, id);
  if (!useCase) return NextResponse.json({ error: "AI Use Case not found" }, { status: 404 });
  return NextResponse.json({ useCase });
}

/** Changes the fields sent. The owner, the System's owner, AI Review Group members and Admins may; another reader gets 403, anyone else 404. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/ai-use-cases/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = useCaseUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid AI Use Case" }, { status: 400 });

  const result = await updateAiUseCase(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ useCase: result.useCase, changed: result.changed });
}

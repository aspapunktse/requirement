import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createAiUseCase, loadUseCaseRegister } from "@/lib/ai-use-cases";
import { useCaseCreateSchema } from "@/lib/ai-use-case-rules";

/**
 * The AI Use Case register (#654). Any signed-in User asks; the list holds the use cases on the Systems they can see. `?systemId=` limits
 * it to one System. It also says whether an AI Review Group is chosen.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const systemId = request.nextUrl.searchParams.get("systemId") ?? undefined;
  const register = await loadUseCaseRegister(auth.user, systemId);
  return NextResponse.json({ useCases: register.items, groupSet: register.groupSet });
}

/**
 * Adds an AI Use Case to a System. The System's owner, an AI Review Group member or an Admin may; anyone else gets 403, and a System the
 * User can't see reads as missing (400). The owner named may be any active User. Information Types must be declared by the System.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const parsed = useCaseCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid AI Use Case" }, { status: 400 });

  const result = await createAiUseCase(auth.user, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ useCase: result.useCase }, { status: 201 });
}

import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createBusinessService, listBusinessServices } from "@/lib/business-services";
import { serviceCreateSchema } from "@/lib/business-service-rules";

/**
 * The Business Service register (#650). Any signed-in User asks; the list holds only the services they may read: those they own,
 * those depending on a System they own, and every one for a Risk Owner or an Admin.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ services: await listBusinessServices(auth.user) });
}

/**
 * Creates a Business Service. Any signed-in User may create one they own; naming someone else as owner takes an Admin or a Risk
 * Owner. Linked Systems (visible to the creator) and Vendors must exist; a retired Vendor can't be linked. With any dependency there is
 * at least one System and exactly one primary System.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const parsed = serviceCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Business Service" }, { status: 400 });

  const result = await createBusinessService(auth.user, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ service: result.service }, { status: 201 });
}

import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createVendor, listVendors } from "@/lib/vendors";
import { canCreateVendor, vendorCreateSchema } from "@/lib/vendor-rules";

/**
 * The Vendor register (#561). Every signed-in User may read it: `?status=active|retired|all` (default all) and `?q=` (a name,
 * ignoring case, spaces and punctuation). Each Vendor carries the number of linked Systems the caller can see, never the others.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  if (status !== null && status !== "active" && status !== "retired" && status !== "all") {
    return NextResponse.json({ error: "status must be active, retired or all" }, { status: 400 });
  }
  const vendors = await listVendors(auth.user, { status: (status as "active" | "retired" | "all" | null) ?? "all", q: params.get("q") ?? undefined });
  return NextResponse.json({ vendors });
}

/**
 * Creates a minimal Vendor: a name and, optionally, a website and a trust or security page. An Admin, a Compliance Manager, or a
 * User who can own a System (the creator, in onboarding) may. A name that looks like an existing Vendor is refused (409) with the
 * matches until the body says `createAnyway: true`.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canCreateVendor(auth.user)) {
    return NextResponse.json({ error: "Only a System Owner, Risk Owner, Compliance Manager or Admin can create a Vendor" }, { status: 403 });
  }

  const parsed = vendorCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Vendor" }, { status: 400 });

  const result = await createVendor(auth.user, parsed.data);
  if (result.status === 409) return NextResponse.json({ error: result.error, matches: result.matches }, { status: 409 });
  return NextResponse.json({ vendor: result.vendor }, { status: 201 });
}

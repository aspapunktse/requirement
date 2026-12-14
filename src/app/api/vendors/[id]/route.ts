import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { editVendor, getVendorProfile } from "@/lib/vendors";
import { canCurateVendors, vendorEditSchema } from "@/lib/vendor-rules";

/**
 * A Vendor's basic profile (#561): its details, the linked Systems the caller can already see with their Onboarding Status and
 * Sensitivity Level, counts over those Systems only, and its history. Every signed-in User may open it; it gives no access to
 * Vendor reviews.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const profile = await getVendorProfile(auth.user, id);
  if (!profile) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  return NextResponse.json({ ...profile, canCurate: canCurateVendors(auth.user) });
}

/** Edits the Vendor's shared name and URLs: Admins and Compliance Managers only. Every linked System's timeline records it. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canCurateVendors(auth.user)) {
    return NextResponse.json({ error: "Only an Admin or a Compliance Manager can edit a Vendor" }, { status: 403 });
  }

  const parsed = vendorEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Vendor" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await editVendor(auth.user, id, parsed.data);
  if (result.status === 404) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  if (result.status === 409) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ vendor: result.vendor });
}

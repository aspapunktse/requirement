import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { canManageVendorReviews, reviewProgrammeSchema } from "@/lib/vendor-review-rules";
import { getVendorReviewView, setReviewProgramme } from "@/lib/vendor-reviews";

/**
 * A Vendor's review programme and review state (#568). Only Admins, Compliance Managers and the named owner and reviewer may read
 * it; anyone else, a Vendor-register reader included, gets 403 and learns nothing about it.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/review-programme">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const result = await getVendorReviewView(auth.user, id);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.view);
}

/**
 * Sets the programme of a Critical Vendor: the relationship owner, the reviewer and the first due date, with a reason (Compliance
 * Managers only). The schedule repeats every 12 months from the first due date.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/review-programme">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canManageVendorReviews(auth.user)) {
    return NextResponse.json({ error: "Only a Compliance Manager can set a Vendor's review programme" }, { status: 403 });
  }
  const parsed = reviewProgrammeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await setReviewProgramme(auth.user, id, parsed.data);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}

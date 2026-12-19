import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { completeReview, reviewAccessRefusal } from "@/lib/organization-policy-review";
import { reviewCompleteSchema } from "@/lib/organization-policy-rules";

type Ctx = { params: Promise<{ id: string }> };

/**
 * The owner completes the policy's review (#613): `{ outcome: "NO_CHANGE" | "REVISE", note? }`. NO_CHANGE moves the next review date on
 * from today; REVISE starts a new draft from the current version. While the owner is deactivated a Compliance Manager or an Admin
 * can complete it; anyone else gets 403 and nothing changes. It is refused with 409 until the review is open (30 days before the
 * date), after it has been completed, and for REVISE while a draft or a version waiting for approval exists.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const refusal = await reviewAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const parsed = reviewCompleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid review" }, { status: 400 });

  const result = await completeReview(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ reviewId: result.reviewId, outcome: result.outcome, nextReviewOn: result.nextReviewOn, draftId: result.draftId }, { status: 201 });
}

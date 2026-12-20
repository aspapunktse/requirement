import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getCurrentRubric } from "@/lib/risk-ratings";

/** `GET /api/risk-rubric`: the current Risk rubric (#634): its version and the label of every likelihood and impact level. Any signed-in User. */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const rubric = await getCurrentRubric(prisma);
  if (!rubric) return NextResponse.json({ error: "No risk rubric is set up" }, { status: 404 });
  return NextResponse.json({ rubric });
}

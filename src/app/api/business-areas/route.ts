import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authenticate, authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { logChangeEvent } from "@/lib/change-events";

/** Every Business Area with the Business Units in it. Any signed-in role may read the list; only an Admin changes it (#665). */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const businessAreas = await prisma.businessArea.findMany({
    orderBy: { name: "asc" },
    include: { businessUnits: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
  });
  return NextResponse.json({ businessAreas });
}

const createBusinessAreaSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_CATALOG);
  if ("response" in auth) return auth.response;

  const parsed = createBusinessAreaSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  try {
    const businessArea = await prisma.$transaction(async (tx) => {
      const created = await tx.businessArea.create({ data: parsed.data, include: { businessUnits: { select: { id: true, name: true } } } });
      await logChangeEvent(null, "BUSINESS_AREA_CHANGED", `Business Area "${created.name}" created`, auth.user.id, tx);
      return created;
    });
    return NextResponse.json({ businessArea }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "A Business Area with that name already exists" }, { status: 409 });
    }
    throw error;
  }
}

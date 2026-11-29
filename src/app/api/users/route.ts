import { NextRequest, NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { ACTIVE_USER } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { isDevAuthStubEnabled, type PublicUser } from "@/lib/acting-user";
import { authenticate, authorize } from "@/lib/api-authz";
import { createUser, createUserSchema } from "@/lib/user-admin";
import { ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE } from "@/lib/catalog";

/**
 * Two callers: the dev-only role switcher (unauthenticated, every user,
 * disabled outside development — see isDevAuthStubEnabled), and a signed-in
 * User who manages Users or the Control Library looking Users up: an ADMIN
 * (e.g. assigning a BUSINESS_RISK_OWNER's Business Unit/Framework scope —
 * see #55) or a role allowed to manage the Requirement Database, i.e. a
 * COMPLIANCE_MANAGER populating the Control Owner picker (#119). Optionally
 * filtered by role; works regardless of the dev stub since it's a real
 * authenticated request. Same PublicUser shape for all of them.
 */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const roleFilter = params.get("role") as UserRole | null;
  const includeDeactivated = params.get("includeDeactivated") === "1";

  const auth = await authenticate(request);
  // ADMIN is one of these roles, so this still covers what an Admin could always do.
  if (!("response" in auth) && ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE.includes(auth.user.role)) {
    // Pickers get active Users only. A management listing (the Business Risk Owner scopes) asks for `includeDeactivated=1` so a
    // leaver's holdings can still be removed (#365); that is honoured here, for the roles above, and nowhere else.
    const users = await prisma.user.findMany({
      where: { ...(includeDeactivated ? {} : ACTIVE_USER), ...(roleFilter ? { role: roleFilter } : {}) },
      select: { id: true, name: true, email: true, role: true, ...(includeDeactivated ? { deactivatedAt: true } : {}) },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ users });
  }

  if (!isDevAuthStubEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const users: PublicUser[] = await prisma.user.findMany({
    where: ACTIVE_USER,
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ users });
}

/** Admin -> Users (#364): an Admin creates a User. Name, email (unique, case-insensitively) and role are required. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, ["ADMIN"]);
  if ("response" in auth) return auth.response;

  const parsed = createUserSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const result = await createUser(auth.user.id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ user: result.user }, { status: 201 });
}

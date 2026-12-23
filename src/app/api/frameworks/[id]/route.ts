import { NextRequest, NextResponse } from "next/server";
import { reconcileAllReviewSteps } from "@/lib/review-steps";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { authenticate, authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE } from "@/lib/catalog";
import { authorizeFrameworkCuration } from "@/lib/framework-curation";
import { canBeControlOwner, CONTROL_OWNER_REFUSAL } from "@/lib/system-permissions";
import { endWaiverApprovalsOutOfScope, systemsWithOpenWaiverApprovals } from "@/lib/waiver-approval-scope";
import {
  BASE_FRAMEWORK_ERRORS,
  checkBaseFrameworkInvariant,
  canSeeDraftFrameworks,
  visibleOrOwnedFrameworksWhere,
  wouldCreateSupersedesCycle,
} from "@/lib/frameworks";

/** Trimmed text where blank means "none": the update stores null. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));
}

const updateFrameworkSchema = z
  .object({
    name: z.string().min(1).optional(),
    version: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    strictComplianceRequired: z.boolean().optional(),
    licensing: z.enum(["PARAPHRASE_ONLY", "QUOTABLE"]).optional(),
    supersedesId: z.string().min(1).nullable().optional(),
    // The System onboarding interview's question about this Framework (null or blank clears it).
    onboardingQuestion: optionalText(200),
    onboardingHint: optionalText(500),
    isBase: z.boolean().optional(),
    // The Framework Owner (#319): a User id, or null to clear it. Any User whatever their role, except a strictly
    // read-only one (as for a Control Owner); only a Compliance Manager or an Admin gets here. Not a Change Event.
    ownerId: z.string().min(1).nullable().optional(),
    // Publishing is POST /api/frameworks/[id]/publish; `status` is only accepted here so an attempt to
    // move a Published Framework back to Draft gets a clear refusal instead of being silently ignored.
    status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  });

/** The fields a Framework Owner may change through PATCH (#320); everything else is a Compliance Manager / Admin field. */
const OWNER_EDITABLE_FIELDS = ["description", "onboardingQuestion", "onboardingHint"];

/** A Framework with its Requirement count; a Draft is a 404 for anyone who can't see Drafts. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const framework = await prisma.framework.findFirst({
    where: { id, ...visibleOrOwnedFrameworksWhere(auth.user) },
    include: { _count: { select: { requirements: true } }, owner: { select: { id: true, name: true } } },
  });
  if (!framework) {
    return NextResponse.json({ error: "Framework not found" }, { status: 404 });
  }
  return NextResponse.json({ framework });
}

/**
 * Updates a Framework. A Compliance Manager or an Admin may change every field. A Framework Owner (#320) may change
 * only the descriptive ones in `OWNER_EDITABLE_FIELDS` on their own non-base Framework; a body that names any other
 * field (name, version, licensing, strictness, supersedes, base flag, owner, status) is refused in full with 403
 * and nothing changes.
 */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]">) {
  const { id } = await ctx.params;
  const auth = await authorizeFrameworkCuration(request, id);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  if (!canSeeDraftFrameworks(auth.user) && body !== null && typeof body === "object" && !Array.isArray(body)) {
    const forbidden = Object.keys(body).filter((key) => !OWNER_EDITABLE_FIELDS.includes(key));
    if (forbidden.length > 0) {
      return NextResponse.json(
        { error: `A Framework Owner can only change the description and the onboarding question and hint; a Compliance Manager or an Admin changes ${forbidden.join(", ")}` },
        { status: 403 },
      );
    }
  }
  const parsed = updateFrameworkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const existing = await prisma.framework.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Framework not found" }, { status: 404 });
  }

  const { status, ...changes } = parsed.data;

  // The onboarding question: never on the base Framework (always in scope), and a hint needs a question.
  const willBeBase = parsed.data.isBase ?? existing.isBase;
  const question = parsed.data.onboardingQuestion !== undefined ? parsed.data.onboardingQuestion : existing.onboardingQuestion;
  const hint = parsed.data.onboardingHint !== undefined ? parsed.data.onboardingHint : existing.onboardingHint;
  if (willBeBase && question) {
    return NextResponse.json(
      {
        error: existing.isBase
          ? "The base Framework is always in every System's scope, so it can't carry an onboarding question"
          : "Clear this Framework's onboarding question before making it the base Framework",
      },
      { status: 409 },
    );
  }
  if (hint && !question) {
    return NextResponse.json({ error: "An onboarding hint needs an onboarding question" }, { status: 400 });
  }
  if (status === "DRAFT" && existing.status === "PUBLISHED") {
    return NextResponse.json(
      {
        error: existing.isBase
          ? "The base Framework can't be moved back to Draft"
          : "A Published Framework can't be moved back to Draft",
      },
      { status: 409 },
    );
  }
  if (status === "PUBLISHED" && existing.status === "DRAFT") {
    return NextResponse.json({ error: "Publish a Framework with POST /api/frameworks/[id]/publish" }, { status: 400 });
  }

  if (parsed.data.isBase === true && !existing.isBase && existing.reviewGroupId) {
    return NextResponse.json(
      { error: "Untie this Framework from its Review Group before making it the base Framework" },
      { status: 409 },
    );
  }

  if (parsed.data.isBase !== undefined) {
    const violation = await checkBaseFrameworkInvariant(id, {
      wasBase: existing.isBase,
      isBase: parsed.data.isBase,
    });
    if (violation) {
      return NextResponse.json({ error: BASE_FRAMEWORK_ERRORS[violation] }, { status: 409 });
    }
  }

  if (parsed.data.ownerId) {
    const owner = await prisma.user.findUnique({ where: { id: parsed.data.ownerId }, select: { role: true, deactivatedAt: true } });
    if (!owner) return NextResponse.json({ error: "Framework Owner not found: no User has that id" }, { status: 400 });
    if (owner.deactivatedAt && parsed.data.ownerId !== existing.ownerId) return NextResponse.json({ error: DEACTIVATED_ASSIGNEE_ERROR }, { status: 400 });
    if (!canBeControlOwner(owner)) return NextResponse.json({ error: CONTROL_OWNER_REFUSAL.replace("Control Owner", "Framework Owner") }, { status: 400 });
  }

  if (parsed.data.supersedesId && (await wouldCreateSupersedesCycle(id, parsed.data.supersedesId))) {
    return NextResponse.json({ error: "A Framework can't supersede itself, directly or indirectly" }, { status: 400 });
  }

  try {
    // Making a Framework base (or not) moves what applies to every System: a Control that stops applying ends its Waiver Approval and
    // resolves its pending request, in the same transaction as the flag (#605).
    const baseFlagChanged = parsed.data.isBase !== undefined && parsed.data.isBase !== existing.isBase;
    const framework = await prisma.$transaction(async (tx) => {
      const updated = await tx.framework.update({ where: { id }, data: changes });
      if (baseFlagChanged) await endWaiverApprovalsOutOfScope(tx, await systemsWithOpenWaiverApprovals(tx), new Date());
      return updated;
    });
    // Making a Framework base (or not) moves Controls between the base step and a group's remit (#199).
    if (parsed.data.isBase !== undefined && parsed.data.isBase !== existing.isBase) await reconcileAllReviewSteps();
    return NextResponse.json({ framework });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ error: "Framework not found" }, { status: 404 });
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "A Framework with that name and version already exists" },
          { status: 409 },
        );
      }
      if (error.code === "P2003") {
        return NextResponse.json({ error: "The superseded Framework does not exist" }, { status: 400 });
      }
    }
    throw error;
  }
}

/** Retires a Framework. Compliance Manager / Admin only: a Framework Owner can't retire their own Framework (#320). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/frameworks/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;


  const existing = await prisma.framework.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Framework not found" }, { status: 404 });
  }
  if (existing.isBase) {
    return NextResponse.json({ error: BASE_FRAMEWORK_ERRORS.LAST_BASE }, { status: 409 });
  }

  // Regulatory Changes are kept as records (#630); the foreign key restricts the delete.
  const changesRefusal = NextResponse.json({ error: "This Framework has Regulatory Changes, which are kept as records, so it can't be retired" }, { status: 409 });
  if ((await prisma.regulatoryChange.count({ where: { frameworkId: id } })) > 0) return changesRefusal;
  // So is the version a change links as its answer (#631).
  const answerRefusal = NextResponse.json({ error: "This Framework is linked as the revised version of a Regulatory Change, so it can't be retired" }, { status: 409 });
  if ((await prisma.regulatoryChange.count({ where: { answeringFrameworkId: id } })) > 0) return answerRefusal;

  const [systemsUsingIt, requirements, supplementaryControls, boundaries] = await Promise.all([
    prisma.system.count({ where: { frameworkScopes: { some: { id } } } }),
    prisma.requirement.count({ where: { frameworkId: id } }),
    prisma.control.count({ where: { originFrameworkId: id } }),
    // A Compliance Boundary that holds it (#418): the foreign key restricts the delete, so refuse it here rather than 500.
    prisma.complianceBoundaryFramework.count({ where: { frameworkId: id } }),
  ]);
  if (systemsUsingIt > 0 || requirements > 0 || supplementaryControls > 0 || boundaries > 0) {
    return NextResponse.json(
      {
        error:
          "This Framework is in use by Systems or a Compliance Boundary, or has Requirements or Supplementary Controls, and can't be retired",
      },
      { status: 409 },
    );
  }

  try {
    await prisma.framework.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Framework not found" }, { status: 404 });
    }
    // A change recorded between the count above and the delete.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003" && (await prisma.regulatoryChange.count({ where: { frameworkId: id } })) > 0) {
      return changesRefusal;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003" && (await prisma.regulatoryChange.count({ where: { answeringFrameworkId: id } })) > 0) {
      return answerRefusal;
    }
    throw error;
  }
}

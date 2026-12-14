import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { TEXT_MAX } from "@/lib/vendor-detail-labels";
import { optionalUrl } from "@/lib/vendor-details";
import { canCreateSystem } from "@/lib/system-permissions";

/**
 * The plain rules of the Vendor register (#561), free of server code so the picker and the Vendors pages can import them in
 * the browser: who may do what, the request bodies, and the likely-match test run before an inline create.
 */

export const VENDOR_NAME_MAX = TEXT_MAX;
export const VENDOR_REASON_MAX = 1000;

/**
 * Who curates the shared record: edits a Vendor's name and URLs, retires and reactivates it. Admins and Compliance Managers
 * only (product-owner decision on #358); a Compliance Manager is otherwise read-only on Systems.
 */
export function canCurateVendors(user: { role: UserRole }) {
  return user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER";
}

/**
 * Who may create a Vendor: the curators, and anyone who can own a System (the System's owner, the creator in onboarding), who
 * creates a minimal one inline when none fits. The route's body is checked the same for everyone.
 */
export function canCreateVendor(user: { role: UserRole }) {
  return canCurateVendors(user) || canCreateSystem(user);
}

const vendorName = z
  .string({ message: "Vendor name is required" })
  .trim()
  .min(1, "Vendor name is required")
  .max(VENDOR_NAME_MAX, `Vendor name can be at most ${VENDOR_NAME_MAX} characters`);

/**
 * `POST /api/vendors`. `createAnyway` answers the likely-match prompt: without it a name that resembles an existing Vendor
 * is refused (409) with the matches, so a distinct supplier that shares a name is created only by saying so.
 */
export const vendorCreateSchema = z.object({
  name: vendorName,
  websiteUrl: optionalUrl("Vendor website"),
  trustUrl: optionalUrl("Vendor trust or security page"),
  createAnyway: z.boolean().optional(),
});

/** `PATCH /api/vendors/[id]`: a field left out is left unchanged; a URL that is empty or null is cleared. */
export const vendorEditSchema = z
  .object({ name: vendorName.optional(), websiteUrl: optionalUrl("Vendor website"), trustUrl: optionalUrl("Vendor trust or security page") })
  .refine((data) => data.name !== undefined || data.websiteUrl !== undefined || data.trustUrl !== undefined, { message: "Provide at least one detail to change" });

/** `POST /api/vendors/[id]/status`: retire or reactivate, always with a reason. */
export const vendorStatusSchema = z.object({
  status: z.enum(["RETIRED", "ACTIVE"], { message: "Status must be RETIRED or ACTIVE" }),
  reason: z
    .string({ message: "A reason is required" })
    .trim()
    .min(1, "A reason is required")
    .max(VENDOR_REASON_MAX, `The reason can be at most ${VENDOR_REASON_MAX} characters`),
});

/** The part of a Vendor the picker and the match prompt need. */
export type VendorChoice = { id: string; name: string; websiteUrl: string | null; retired: boolean };

const LEGAL_FORMS = new Set(["ab", "aktiebolag", "inc", "incorporated", "llc", "ltd", "limited", "gmbh", "corp", "corporation", "co", "plc", "oy", "as", "sa", "bv", "nv", "ag", "se"]);

/**
 * A name reduced for comparing: lower case, accents and punctuation gone, "&" as "and", trailing legal forms ("AB", "Inc.", "GmbH")
 * dropped, spaces removed. "Acme Corp." and "ACME  corp" and "Åcme" all come out alike.
 */
export function normalizeVendorName(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  while (words.length > 1 && LEGAL_FORMS.has(words[words.length - 1])) words.pop();
  return words.join("");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

export type VendorMatchKind = "same" | "close" | "contains";

/** How an existing name resembles the typed one, or null: the same name once normalized, a close spelling, or one inside the other. */
export function matchKind(typed: string, existing: string): VendorMatchKind | null {
  const a = normalizeVendorName(typed);
  const b = normalizeVendorName(existing);
  if (a === "" || b === "") return null;
  if (a === b) return "same";
  const longest = Math.max(a.length, b.length);
  // One typo in a short name, two in a longer one: "Atlasian" for "Atlassian", but never "SAP" for "SAS".
  const allowed = longest <= 4 ? 0 : longest <= 9 ? 1 : 2;
  if (editDistance(a, b) <= allowed) return "close";
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // "Microsoft" inside "Microsoft Azure": a likely duplicate of a shorter name, from four characters up so "AB" never matches everything.
  if (short.length >= 4 && long.startsWith(short)) return "contains";
  return null;
}

const KIND_ORDER: Record<VendorMatchKind, number> = { same: 0, close: 1, contains: 2 };

/** The existing Vendors that look like `name`, closest first, then by name. Retired ones are included (flagged by `retired`). */
export function findLikelyMatches<T extends { name: string }>(name: string, vendors: T[]): (T & { match: VendorMatchKind })[] {
  const matches: (T & { match: VendorMatchKind })[] = [];
  for (const vendor of vendors) {
    const kind = matchKind(name, vendor.name);
    if (kind) matches.push({ ...vendor, match: kind });
  }
  return matches.sort((x, y) => KIND_ORDER[x.match] - KIND_ORDER[y.match] || x.name.localeCompare(y.name));
}

/** The Prisma `select` fragment every read surface adds so a System's vendor shows under the linked Vendor's live name. */
export const VENDOR_NAME_SELECT = { vendorRecord: { select: { name: true } } } as const;

/** The live name a System's vendor is shown under: the linked Vendor's, else the legacy string, else null. */
export function effectiveVendorName(system: { vendor: string | null; vendorRecord?: { name: string } | null }): string | null {
  return system.vendorRecord?.name ?? system.vendor;
}

/** `POST /api/vendors/[id]/duplicate`: the Vendor to keep, and why the duplicate is retired. */
export const vendorDuplicateSchema = z.object({
  targetVendorId: z.string({ message: "Pick the Vendor to keep" }).min(1, "Pick the Vendor to keep"),
  reason: vendorStatusSchema.shape.reason,
});

/**
 * Which linked Systems move when a duplicate Vendor is merged (#563). One rule, one place: a System whose evaluation is still open
 * (`evaluationClosedAt` empty) moves to the kept Vendor; a System whose evaluation was closed keeps its link to the duplicate. The
 * product owner can still widen it to every System by changing this one function.
 */
export function movesWithDuplicate(system: { evaluationClosedAt: Date | null }): boolean {
  return system.evaluationClosedAt === null;
}

export const DUPLICATE_STAY_NOTE = "Evaluation closed: keeps its link to the duplicate Vendor";

/** The most Systems one legacy-link request may carry. */
export const LEGACY_LINK_MAX = 500;

/**
 * `POST /api/legacy-vendors/link` (#562): link unresolved legacy Systems to an existing Vendor (`vendorId`) or to a new one made
 * from legacy values (`create`, the body of `POST /api/vendors`). Exactly one of the two.
 */
export const legacyLinkSchema = z
  .object({
    systemIds: z
      .array(z.string({ message: "System ids must be text" }).min(1, "System ids must not be empty"), { message: "Choose the Systems to link" })
      .min(1, "Choose at least one System")
      .max(LEGACY_LINK_MAX, `Link at most ${LEGACY_LINK_MAX} Systems at a time`),
    vendorId: z.string({ message: "Vendor must be text" }).min(1, "Choose a Vendor").optional(),
    create: vendorCreateSchema.optional(),
  })
  .strict()
  .refine((data) => (data.vendorId === undefined) !== (data.create === undefined), { message: "Choose an existing Vendor or create a new one, not both" });

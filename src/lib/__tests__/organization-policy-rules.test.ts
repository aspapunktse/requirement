import { describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import {
  POLICY_ROLES,
  POLICY_ROLE_LABEL,
  audienceLabel,
  canEditPolicyDraft,
  canManagePolicies,
  addMonths,
  canDecidePolicyVersion,
  canCompletePolicyReview,
  reviewSchedule,
  canReadPolicy,
  dayOf,
  decisionSchema,
  isPublished,
  nextReviewOn,
  nextVersionNumber,
  versionLabel,
  draftCreateSchema,
  policyCreateSchema,
  policyEditSchema,
} from "../organization-policy-rules";

const user = (role: UserRole, id = "u1") => ({ id, role });
const policy = (over: Partial<Parameters<typeof canReadPolicy>[1]> = {}) => ({ ownerId: "owner", audience: "ALL_USERS" as const, audienceRoles: [] as UserRole[], hasCurrentVersion: false, ...over });
const valid = { title: "AUP", ownerId: "u1", controlIds: ["c1"], readers: { audience: "ALL_USERS" } };

describe("Organization Policy rules (#610)", () => {
  it("lists every role the app has, with a label", () => {
    expect([...POLICY_ROLES].sort()).toEqual(Object.values(UserRole).sort());
    for (const role of POLICY_ROLES) expect(POLICY_ROLE_LABEL[role]).toBeTruthy();
  });

  it("lets only Admins and Compliance Managers manage policies, and the owner too edit the draft", () => {
    for (const role of POLICY_ROLES) expect(canManagePolicies(user(role))).toBe(role === "ADMIN" || role === "COMPLIANCE_MANAGER");
    expect(canEditPolicyDraft(user("SYSTEM_OWNER", "owner"), { ownerId: "owner" })).toBe(true);
    expect(canEditPolicyDraft(user("SYSTEM_OWNER", "x"), { ownerId: "owner" })).toBe(false);
    expect(canEditPolicyDraft(user("COMPLIANCE_MANAGER", "x"), { ownerId: "owner" })).toBe(true);
  });

  it("shows an unapproved policy to its owner, Compliance Managers and Admins only, whatever its readers", () => {
    const p = policy({ audience: "ROLES", audienceRoles: ["VIEWER"] });
    expect(canReadPolicy(user("VIEWER"), p)).toBe(false);
    expect(canReadPolicy(user("INTERNAL_AUDITOR"), policy())).toBe(false);
    expect(canReadPolicy(user("VIEWER", "owner"), p)).toBe(true);
    expect(canReadPolicy(user("ADMIN"), p)).toBe(true);
    expect(canReadPolicy(user("COMPLIANCE_MANAGER"), p)).toBe(true);
  });

  it("shows an approved policy to all Users, or to the chosen roles", () => {
    expect(canReadPolicy(user("INTERNAL_AUDITOR"), policy({ hasCurrentVersion: true }))).toBe(true);
    const p = policy({ hasCurrentVersion: true, audience: "ROLES", audienceRoles: ["VIEWER"] });
    expect(canReadPolicy(user("VIEWER"), p)).toBe(true);
    expect(canReadPolicy(user("REVIEWER"), p)).toBe(false);
  });

  it("validates a new policy: cadence defaults to 12, whole positive months, readers, Controls", () => {
    expect(policyCreateSchema.parse(valid).cadenceMonths).toBe(12);
    expect(policyCreateSchema.parse({ ...valid, controlIds: ["c1", "c1", "c2"] }).controlIds).toEqual(["c1", "c2"]);
    expect(policyCreateSchema.safeParse({ ...valid, cadenceMonths: 0 }).success).toBe(false);
    expect(policyCreateSchema.safeParse({ ...valid, cadenceMonths: 1.5 }).success).toBe(false);
    expect(policyCreateSchema.safeParse({ ...valid, cadenceMonths: 121 }).success).toBe(false);
    expect(policyCreateSchema.safeParse({ ...valid, controlIds: [] }).success).toBe(false);
    expect(policyCreateSchema.safeParse({ ...valid, readers: { audience: "ROLES", roles: [] } }).success).toBe(false);
    expect(policyCreateSchema.safeParse({ ...valid, readers: { audience: "ROLES", roles: ["NOPE"] } }).success).toBe(false);
    expect(policyCreateSchema.parse({ ...valid, readers: { audience: "ROLES", roles: ["VIEWER", "ADMIN"] } }).readers).toEqual({ audience: "ROLES", roles: ["ADMIN", "VIEWER"] });
    expect(policyCreateSchema.safeParse({ ...valid, title: "  " }).success).toBe(false);
  });

  it("validates an edit and a draft", () => {
    expect(policyEditSchema.safeParse({}).success).toBe(false);
    expect(policyEditSchema.safeParse({ cadenceMonths: 6 }).success).toBe(true);
    expect(draftCreateSchema.safeParse({ documentUrl: "https://x.example/v1" }).success).toBe(true);
    expect(draftCreateSchema.safeParse({ documentUrl: "x.example/v1" }).success).toBe(false);
    expect(draftCreateSchema.parse({ documentUrl: "https://x.example/v1", summary: "  " }).summary).toBeNull();
  });

  it("names the readers", () => {
    expect(audienceLabel("ALL_USERS", [])).toBe("All active Users");
    expect(audienceLabel("ROLES", ["VIEWER", "ADMIN"])).toBe("Admin, Viewer");
  });
});

describe("approval rules (#611)", () => {
  it("lets an Admin who is not the author decide, and nobody else", () => {
    expect(canDecidePolicyVersion({ id: "a2", role: "ADMIN" }, { submittedById: "a1" })).toBe(true);
    expect(canDecidePolicyVersion({ id: "a1", role: "ADMIN" }, { submittedById: "a1" })).toBe(false);
    for (const role of ["COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER", "VIEWER"] as const) expect(canDecidePolicyVersion({ id: "x", role }, { submittedById: "a1" })).toBe(false);
  });

  it("numbers the next version: 1.0 first whatever it is marked, then major and minor", () => {
    expect(nextVersionNumber([], "MINOR")).toEqual({ major: 1, minor: 0 });
    expect(nextVersionNumber([], "MAJOR")).toEqual({ major: 1, minor: 0 });
    expect(nextVersionNumber([{ major: 1, minor: 0 }], "MINOR")).toEqual({ major: 1, minor: 1 });
    expect(nextVersionNumber([{ major: 1, minor: 0 }, { major: 1, minor: 3 }], "MAJOR")).toEqual({ major: 2, minor: 0 });
    expect(nextVersionNumber([{ major: 1, minor: 3 }, { major: 2, minor: 0 }], "MINOR")).toEqual({ major: 2, minor: 1 });
    expect(versionLabel(2, 1)).toBe("2.1");
  });

  it("adds months to a day, clamping to the end of a shorter month", () => {
    const at = (iso: string, months: number) => dayOf(addMonths(new Date(`${iso}T00:00:00Z`), months));
    expect(at("2026-12-19", 12)).toBe("2027-12-19");
    expect(at("2026-12-19", 1)).toBe("2027-01-19");
    expect(at("2026-01-31", 1)).toBe("2026-02-28");
    expect(at("2027-12-31", 2)).toBe("2028-02-29");
    expect(at("2026-12-19", 120)).toBe("2036-12-19");
    expect(dayOf(nextReviewOn(new Date("2026-06-15T00:00:00Z"), 6))).toBe("2026-12-15");
  });

  it("compares publication days, not instants", () => {
    expect(isPublished(new Date("2026-12-19T00:00:00Z"), new Date("2026-12-19T23:59:00Z"))).toBe(true);
    expect(isPublished(new Date("2026-12-20T00:00:00Z"), new Date("2026-12-19T23:59:00Z"))).toBe(false);
  });

  it("validates a decision", () => {
    expect(decisionSchema.safeParse({ decision: "APPROVE", revision: "MINOR", publishedOn: "2027-01-05" }).success).toBe(true);
    expect(decisionSchema.safeParse({ decision: "APPROVE", revision: "MINOR" }).success).toBe(true);
    expect(decisionSchema.safeParse({ decision: "APPROVE" }).success).toBe(false);
    expect(decisionSchema.safeParse({ decision: "APPROVE", revision: "MAJOR", publishedOn: "2027-13-45" }).success).toBe(false);
    expect(decisionSchema.safeParse({ decision: "SEND_BACK", reason: "  Why  " })).toMatchObject({ success: true, data: { reason: "Why" } });
    expect(decisionSchema.safeParse({ decision: "SEND_BACK", reason: " " }).success).toBe(false);
    expect(decisionSchema.safeParse({ decision: "SEND_BACK" }).success).toBe(false);
  });
});

describe("the owner review (#613)", () => {
  const current = { id: "v1", publishedOn: new Date("2026-01-15T00:00:00Z") };
  const at = (day: string) => new Date(`${day}T12:00:00Z`);

  it("derives the date from the publication day plus the cadence and opens 30 days before it", () => {
    const schedule = (day: string) => reviewSchedule({ cadenceMonths: 12, current, reviews: [] }, at(day));
    expect(schedule("2026-12-15")).toMatchObject({ state: "SCHEDULED", nextOn: new Date("2027-01-15T00:00:00Z"), opensOn: new Date("2026-12-16T00:00:00Z") });
    expect(schedule("2026-12-16").state).toBe("DUE");
    expect(schedule("2027-01-15").state).toBe("DUE");
    expect(schedule("2027-01-16").state).toBe("OVERDUE");
  });

  it("opens a monthly review halfway through its month, so it never reopens on the day it was completed", () => {
    const reviewed = [{ versionId: "v1", outcome: "NO_CHANGE" as const, completedAt: at("2027-04-15") }];
    const schedule = reviewSchedule({ cadenceMonths: 1, current, reviews: reviewed }, at("2027-04-15"));
    expect(schedule).toMatchObject({ state: "SCHEDULED", nextOn: new Date("2027-05-15T00:00:00Z"), opensOn: new Date("2027-04-30T00:00:00Z") });
    expect(reviewSchedule({ cadenceMonths: 1, current, reviews: reviewed }, at("2027-04-30")).state).toBe("DUE");
  });

  it("counts only a no-change review from the current version's publication day on, and a revise review marks the version in revision", () => {
    const review = (outcome: "NO_CHANGE" | "REVISE", day: string, versionId = "v1") => ({ versionId, outcome, completedAt: at(day) });
    expect(reviewSchedule({ cadenceMonths: 6, current, reviews: [review("NO_CHANGE", "2026-06-01")] }, at("2026-07-01")).nextOn).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(reviewSchedule({ cadenceMonths: 6, current, reviews: [review("NO_CHANGE", "2026-01-10", "v0")] }, at("2026-07-01")).nextOn).toEqual(new Date("2026-07-15T00:00:00Z"));
    expect(reviewSchedule({ cadenceMonths: 12, current, reviews: [review("REVISE", "2027-01-05")] }, at("2027-03-01")).state).toBe("IN_REVISION");
    expect(reviewSchedule({ cadenceMonths: 12, current: null, reviews: [] }, at("2027-03-01")).state).toBe("NONE");
  });

  it("lets the owner complete, and a Compliance Manager or an Admin only when the owner is deactivated", () => {
    const policy = (ownerDeactivated: boolean) => ({ ownerId: "o", ownerDeactivated });
    expect(canCompletePolicyReview({ id: "o", role: "SYSTEM_OWNER" }, policy(false))).toBe(true);
    for (const role of ["COMPLIANCE_MANAGER", "ADMIN"] as const) {
      expect(canCompletePolicyReview({ id: "x", role }, policy(false))).toBe(false);
      expect(canCompletePolicyReview({ id: "x", role }, policy(true))).toBe(true);
    }
    expect(canCompletePolicyReview({ id: "x", role: "SYSTEM_OWNER" }, policy(true))).toBe(false);
    expect(canCompletePolicyReview({ id: "o", role: "SYSTEM_OWNER" }, policy(true))).toBe(false);
  });
});

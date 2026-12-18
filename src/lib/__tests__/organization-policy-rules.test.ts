import { describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import {
  POLICY_ROLES,
  POLICY_ROLE_LABEL,
  audienceLabel,
  canEditPolicyDraft,
  canManagePolicies,
  canReadPolicy,
  draftCreateSchema,
  policyCreateSchema,
  policyEditSchema,
} from "../organization-policy-rules";

const user = (role: UserRole, id = "u1") => ({ id, role });
const policy = (over: Partial<Parameters<typeof canReadPolicy>[1]> = {}) => ({ ownerId: "owner", audience: "ALL_USERS" as const, audienceRoles: [] as UserRole[], hasApprovedVersion: false, ...over });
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
    expect(canReadPolicy(user("INTERNAL_AUDITOR"), policy({ hasApprovedVersion: true }))).toBe(true);
    const p = policy({ hasApprovedVersion: true, audience: "ROLES", audienceRoles: ["VIEWER"] });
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

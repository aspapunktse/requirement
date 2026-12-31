// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { requestAs } from "@/test/provider-fixtures";
import { MAX_DOCUMENT_FILE_BYTES } from "@/lib/system-document-file";
import { createDraft, createPolicy, listPolicies, loadPolicyView } from "@/lib/organization-policies";
import { addMonths, dayOf } from "@/lib/organization-policy-rules";
import { PATCH as PATCH_DRAFT, POST as POST_DRAFT } from "../[id]/draft/route";
import { DELETE as DELETE_FILE, GET as GET_FILE, PUT as PUT_FILE } from "../[id]/versions/[versionId]/file/route";
import { POST as SUBMIT } from "../[id]/versions/[versionId]/submit/route";
import { POST as DECIDE } from "../[id]/versions/[versionId]/decision/route";

/**
 * Organization Policies, slice 2 (#611): the retained copy, submitting a draft, the Admin's decision, the immutable approved version,
 * who reads what, and concurrent decisions. Every refusal asserts the database is unchanged.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  admin2: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  owner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  viewer: "VIEWER",
  reviewer: "REVIEWER",
};
const users: Record<string, string> = {};
let controlId: string;
const policyIds: string[] = [];

const ctx = (id: string, versionId: string) => ({ params: Promise.resolve({ id, versionId }) });
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const URL_V = "https://docs.example.test/aup/v";
const PDF = "application/pdf";

function formRequest(userId: string | null, path: string, method: string, form: FormData) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${path}`, { method, headers, body: form });
}
const fileForm = (name: string, content: string | Uint8Array, type: string) => {
  const form = new FormData();
  form.append("file", new File([content as BlobPart], name, { type }));
  return form;
};
const filePath = (id: string, versionId: string) => `/api/organization/policies/${id}/versions/${versionId}/file`;
const putFile = (who: string, id: string, versionId: string, form: FormData) => PUT_FILE(formRequest(users[who], filePath(id, versionId), "PUT", form), ctx(id, versionId));
const removeFile = (who: string, id: string, versionId: string) => DELETE_FILE(requestAs(filePath(id, versionId), users[who], "DELETE"), ctx(id, versionId));
const download = (who: string | null, id: string, versionId: string) => GET_FILE(requestAs(filePath(id, versionId), who ? users[who] : null, "GET"), ctx(id, versionId));
const submit = (who: string, id: string, versionId: string) => SUBMIT(requestAs(`/api/organization/policies/${id}/versions/${versionId}/submit`, users[who], "POST"), ctx(id, versionId));
const decide = (who: string, id: string, versionId: string, body: unknown) =>
  DECIDE(requestAs(`/api/organization/policies/${id}/versions/${versionId}/decision`, users[who], "POST", body), ctx(id, versionId));
const approve = (who: string, id: string, versionId: string, revision: "MAJOR" | "MINOR" = "MAJOR", extra: Record<string, unknown> = {}) =>
  decide(who, id, versionId, { decision: "APPROVE", revision, ...extra });

async function newPolicy(over: { readers?: { audience: "ALL_USERS" } | { audience: "ROLES"; roles: UserRole[] }; cadenceMonths?: number } = {}) {
  const result = await createPolicy(
    { id: users.admin, role: "ADMIN" },
    {
      title: `Test 611 Policy ${suffix} ${policyIds.length}`,
      ownerId: users.owner,
      controlIds: [controlId],
      readers: over.readers ?? { audience: "ROLES", roles: ["VIEWER"] },
      cadenceMonths: over.cadenceMonths ?? 12,
    },
  );
  if (!result.ok) throw new Error(result.error);
  policyIds.push(result.policyId);
  return result.policyId;
}

/** A draft with a link and a copy; submitted by `by` when asked. Returns the ids. */
async function draftWithCopy(policyId: string, opts: { copy?: boolean; submitBy?: string; name?: string } = {}) {
  const draft = await createDraft({ id: users.admin, role: "ADMIN" }, policyId, { documentUrl: `${URL_V}${Date.now()}`, summary: "Changed things" });
  if (!draft.ok) throw new Error(draft.error);
  if (opts.copy !== false) {
    const response = await putFile("cm", policyId, draft.draftId, fileForm(opts.name ?? "aup.pdf", "the approved text", PDF));
    if (response.status !== 200) throw new Error(`upload failed ${response.status} ${await response.text()}`);
  }
  if (opts.submitBy) {
    const response = await submit(opts.submitBy, policyId, draft.draftId);
    if (response.status !== 200) throw new Error(`submit failed ${response.status}`);
  }
  return draft.draftId;
}

/** Everything a refused write must leave alone, for one policy. */
async function snapshot(policyId: string) {
  return {
    versions: await prisma.organizationPolicyVersion.findMany({ where: { policyId }, orderBy: { id: "asc" } }),
    files: await prisma.organizationPolicyVersionFile.findMany({ where: { version: { policyId } }, orderBy: { id: "asc" } }),
    history: await prisma.organizationPolicyHistory.findMany({ where: { policyId }, orderBy: { id: "asc" } }),
  };
}
const events = () => prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-611-${key}-${suffix}@example.com`, name: `Test 611 ${key}`, role } })).id;
  }
  users.goneAdmin = (await prisma.user.create({ data: { email: `test-611-gone-${suffix}@example.com`, name: "Test 611 gone", role: "ADMIN", deactivatedAt: new Date() } })).id;
  controlId = (
    await prisma.control.create({
      data: { code: `TEST611-${suffix}`, title: "Test 611 control", description: "x", category: "Security", applicability: "ORGANIZATIONAL" },
    })
  ).id;
});

afterAll(async () => {
  await prisma.organizationPolicy.deleteMany({ where: { id: { in: policyIds } } });
  await prisma.control.deleteMany({ where: { id: controlId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("the retained copy (#611)", { timeout: 30_000 }, () => {
  it("is stored with the draft, rules as a Document Requirement's file, and written to the history", async () => {
    const id = await newPolicy();
    const draft = await createDraft({ id: users.admin, role: "ADMIN" }, id, { documentUrl: `${URL_V}1` });
    if (!draft.ok) throw new Error("draft");
    const versionId = draft.draftId;
    const response = await putFile("owner", id, versionId, fileForm("Acceptable use.pdf", "hello", PDF));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ replaced: false });
    const stored = await prisma.organizationPolicyVersionFile.findUniqueOrThrow({ where: { versionId } });
    expect(stored).toMatchObject({ fileName: "Acceptable use.pdf", contentType: PDF, size: 5, uploadedById: users.owner });
    expect(stored.sha256).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");

    const replaced = await putFile("cm", id, versionId, fileForm("v2.docx", "other text", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
    expect(await replaced.json()).toEqual({ replaced: true });
    expect(await prisma.organizationPolicyVersionFile.count({ where: { versionId } })).toBe(1);
    const history = await prisma.organizationPolicyHistory.findMany({ where: { policyId: id, kind: "DRAFT_COPY_ATTACHED" }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.detail.split(":")[0])).toEqual(["Attached the retained copy of the draft", "Replaced the retained copy of the draft"]);
    expect(history[0].actorId).toBe(users.owner);

    const removed = await removeFile("admin", id, versionId);
    expect(removed.status).toBe(200);
    expect(await prisma.organizationPolicyVersionFile.count({ where: { versionId } })).toBe(0);
    expect((await removeFile("admin", id, versionId)).status).toBe(404);
    expect(await prisma.organizationPolicyHistory.count({ where: { policyId: id, kind: "DRAFT_COPY_REMOVED" } })).toBe(1);
  });

  it("refuses the wrong type, an oversized file, an empty file and a body without a file, changing nothing", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { copy: false });
    const before = await snapshot(id);
    expect((await putFile("owner", id, versionId, fileForm("evil.exe", "x", "application/octet-stream"))).status).toBe(415);
    expect((await putFile("owner", id, versionId, fileForm("page.pdf", "x", "text/html"))).status).toBe(415);
    expect((await putFile("owner", id, versionId, fileForm("big.pdf", new Uint8Array(MAX_DOCUMENT_FILE_BYTES + 1), PDF))).status).toBe(413);
    expect((await putFile("owner", id, versionId, fileForm("empty.pdf", "", PDF))).status).toBe(400);
    expect((await putFile("owner", id, versionId, new FormData())).status).toBe(400);
    expect(await snapshot(id)).toEqual(before);
    // The cap itself is accepted.
    expect((await putFile("owner", id, versionId, fileForm("max.pdf", new Uint8Array(MAX_DOCUMENT_FILE_BYTES), PDF))).status).toBe(200);
  });

  it("is attached by the owner, a Compliance Manager or an Admin only; everyone else gets 403 and nothing changes", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { copy: false });
    const before = await snapshot(id);
    for (const who of ["viewer", "other", "reviewer"]) {
      expect((await putFile(who, id, versionId, fileForm("a.pdf", "x", PDF))).status, who).toBe(403);
      expect((await removeFile(who, id, versionId)).status, who).toBe(403);
    }
    expect(
      (await PUT_FILE(formRequest(null, filePath(id, versionId), "PUT", fileForm("a.pdf", "x", PDF)), ctx(id, versionId))).status,
    ).toBe(401);
    expect(await snapshot(id)).toEqual(before);
  });

  it("answers 404 for a version of another policy and for a missing policy", async () => {
    const a = await newPolicy();
    const b = await newPolicy();
    const versionOfA = await draftWithCopy(a, { copy: false });
    const before = await snapshot(a);
    expect((await putFile("admin", b, versionOfA, fileForm("a.pdf", "x", PDF))).status).toBe(404);
    expect((await putFile("admin", "no-such-policy", versionOfA, fileForm("a.pdf", "x", PDF))).status).toBe(404);
    expect((await putFile("admin", a, "no-such-version", fileForm("a.pdf", "x", PDF))).status).toBe(404);
    expect(await snapshot(a)).toEqual(before);
  });
});

describe("submitting a draft (#611)", { timeout: 30_000 }, () => {
  it("is refused without the copy, changing nothing", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { copy: false });
    const before = await snapshot(id);
    const response = await submit("owner", id, versionId);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/copy/);
    expect(await snapshot(id)).toEqual(before);
    expect((await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } })).state).toBe("DRAFT");
  });

  it.each(["owner", "cm", "admin"])("lets %s submit a draft that has its link and copy, recording who submitted it", async (who) => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id);
    const response = await submit(who, id, versionId);
    expect(response.status).toBe(200);
    const version = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } });
    expect(version).toMatchObject({ state: "SUBMITTED", submittedById: users[who], returnReason: null });
    expect(version.submittedAt).toBeInstanceOf(Date);
    const entry = await prisma.organizationPolicyHistory.findFirstOrThrow({ where: { policyId: id, kind: "VERSION_SUBMITTED" } });
    expect(entry).toMatchObject({ actorId: users[who], versionId });
  });

  it("is refused for others (403), for a version that is not a draft (409) and for a missing version (404)", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id);
    const before = await snapshot(id);
    for (const who of ["viewer", "other", "reviewer"]) expect((await submit(who, id, versionId)).status, who).toBe(403);
    expect((await submit("owner", id, "no-such-version")).status).toBe(404);
    expect(await snapshot(id)).toEqual(before);
    expect((await submit("owner", id, versionId)).status).toBe(200);
    const submitted = await snapshot(id);
    expect((await submit("owner", id, versionId)).status).toBe(409);
    expect(await snapshot(id)).toEqual(submitted);
  });

  it("makes the version read-only: no edit, replace, remove or second draft while it waits", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "owner" });
    const before = await snapshot(id);
    expect((await putFile("admin", id, versionId, fileForm("new.pdf", "new", PDF))).status).toBe(409);
    expect((await removeFile("admin", id, versionId)).status).toBe(409);
    const patch = await PATCH_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.admin, "PATCH", { documentUrl: "https://docs.example.test/changed" }), idCtx(id));
    expect(patch.status).toBe(404);
    const second = await POST_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.admin, "POST", { documentUrl: "https://docs.example.test/second" }), idCtx(id));
    expect(second.status).toBe(409);
    expect(await snapshot(id)).toEqual(before);
  });
});

describe("the Admin's decision (#611)", { timeout: 30_000 }, () => {
  it("lets an Admin who did not submit approve it: number 1.0, approver, approval and publication dates, next review", async () => {
    const id = await newPolicy({ cadenceMonths: 6 });
    const versionId = await draftWithCopy(id, { submitBy: "admin" });
    const before = await events();
    const response = await approve("admin2", id, versionId, "MAJOR");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ state: "APPROVED", label: "1.0" });
    const version = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } });
    expect(version).toMatchObject({ state: "APPROVED", revision: "MAJOR", versionMajor: 1, versionMinor: 0, approvedById: users.admin2, submittedById: users.admin });
    expect(dayOf(version.publishedOn!)).toBe(dayOf(version.approvedAt!));
    const entry = await prisma.organizationPolicyHistory.findFirstOrThrow({ where: { policyId: id, kind: "VERSION_APPROVED" } });
    expect(entry).toMatchObject({ actorId: users.admin2, versionId });
    expect(entry.detail).toContain("Approved version 1.0 as a major revision");
    const view = await loadPolicyView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, id);
    expect(view?.current).toMatchObject({ label: "1.0", status: "CURRENT", approvedByName: "Test 611 admin2", publishedOn: dayOf(version.publishedOn!) });
    // addMonths keeps to the month's last day (31 December + 6 months is 30 June); setUTCMonth would roll over to 1 July.
    expect(view?.current?.nextReviewOn).toBe(dayOf(addMonths(version.publishedOn!, 6)));
    // A policy touches no System, Control status or score: no Change Event.
    expect(await events()).toBe(before);
  });

  it("is refused for the Admin who submitted it, for non-Admins and for a deactivated Admin, with nothing changed", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "admin" });
    const before = await snapshot(id);
    expect((await approve("admin", id, versionId)).status).toBe(403);
    expect((await decide("admin", id, versionId, { decision: "SEND_BACK", reason: "mine" })).status).toBe(403);
    for (const who of ["cm", "owner", "viewer", "reviewer"]) expect((await approve(who, id, versionId)).status, who).toBe(403);
    expect((await approve("goneAdmin", id, versionId)).status).toBe(401);
    expect(await snapshot(id)).toEqual(before);
  });

  it("lets a different Admin decide a version a Compliance Manager or the owner submitted (and either Admin when a non-Admin submitted)", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "cm" });
    expect((await approve("admin", id, versionId)).status).toBe(200);
  });

  it("sends a version back to draft only with a reason; the draft keeps its link and copy and shows the reason", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "owner" });
    const before = await snapshot(id);
    for (const body of [{ decision: "SEND_BACK" }, { decision: "SEND_BACK", reason: "   " }, { decision: "SEND_BACK", reason: "x".repeat(2001) }, { decision: "MAYBE" }, {}]) {
      expect((await decide("admin", id, versionId, body)).status).toBe(400);
    }
    expect(await snapshot(id)).toEqual(before);

    const response = await decide("admin", id, versionId, { decision: "SEND_BACK", reason: "Section 3 is unclear" });
    expect(response.status).toBe(200);
    const version = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId }, include: { file: true } });
    expect(version).toMatchObject({ state: "DRAFT", returnReason: "Section 3 is unclear", submittedById: null, submittedAt: null, approvedById: null, versionMajor: null });
    expect(version.file).not.toBeNull();
    expect(await prisma.organizationPolicyHistory.count({ where: { policyId: id, kind: "VERSION_SENT_BACK" } })).toBe(1);
    expect((await loadPolicyView({ id: users.owner, role: "SYSTEM_OWNER" }, id))?.draft?.returnReason).toBe("Section 3 is unclear");

    // The draft is editable again, can be submitted again, and the reason goes with the new submission.
    expect((await PATCH_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.owner, "PATCH", { summary: "Fixed section 3" }), idCtx(id))).status).toBe(200);
    expect((await submit("owner", id, versionId)).status).toBe(200);
    expect((await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } })).returnReason).toBeNull();
  });

  it("answers 400 for a bad body and 404 for a missing version; a decision on a draft is 409", async () => {
    const id = await newPolicy();
    const draftId = await draftWithCopy(id);
    const versionId = await draftWithCopy(await newPolicy(), { submitBy: "owner" });
    const before = await snapshot(id);
    expect((await approve("admin2", id, draftId)).status).toBe(409);
    expect((await decide("admin2", id, draftId, { decision: "SEND_BACK", reason: "no" })).status).toBe(409);
    expect((await approve("admin2", id, "no-such-version")).status).toBe(404);
    expect((await approve("admin2", id, versionId)).status).toBe(404); // a version of another policy
    expect((await decide("admin2", id, draftId, { decision: "APPROVE" })).status).toBe(400);
    expect((await decide("admin2", id, draftId, { decision: "APPROVE", revision: "HUGE" })).status).toBe(400);
    expect((await decide("admin2", id, draftId, { decision: "APPROVE", revision: "MAJOR", publishedOn: "next week" })).status).toBe(400);
    expect((await decide("admin2", id, draftId, { decision: "APPROVE", revision: "MAJOR", publishedOn: "2026-02-30" })).status).toBe(400);
    expect(await snapshot(id)).toEqual(before);
  });

  it("lets exactly one of two concurrent decisions land", async () => {
    for (const [first, second] of [
      [{ decision: "APPROVE", revision: "MAJOR" }, { decision: "SEND_BACK", reason: "No" }],
      [{ decision: "APPROVE", revision: "MAJOR" }, { decision: "APPROVE", revision: "MINOR" }],
    ] as const) {
      const id = await newPolicy();
      const versionId = await draftWithCopy(id, { submitBy: "owner" });
      const [a, b] = await Promise.all([decide("admin", id, versionId, first), decide("admin2", id, versionId, second)]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const decisions = await prisma.organizationPolicyHistory.count({ where: { policyId: id, kind: { in: ["VERSION_APPROVED", "VERSION_SENT_BACK"] } } });
      expect(decisions).toBe(1);
      const version = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } });
      expect(version.state === "APPROVED" ? version.versionMajor : version.returnReason).toBeTruthy();
    }
  });
});

describe("version numbers and dates (#611)", { timeout: 30_000 }, () => {
  async function approvedSequence(marks: ("MAJOR" | "MINOR")[], id: string) {
    const labels: string[] = [];
    for (const mark of marks) {
      const versionId = await draftWithCopy(id, { submitBy: "owner" });
      const response = await approve("admin", id, versionId, mark);
      expect(response.status).toBe(200);
      labels.push((await response.json()).label);
    }
    return labels;
  }

  it("numbers versions sequentially: the first is 1.0 however it is marked, a minor adds to the major, a major starts the next", async () => {
    expect(await approvedSequence(["MINOR", "MINOR", "MAJOR", "MINOR", "MINOR", "MAJOR"], await newPolicy())).toEqual(["1.0", "1.1", "2.0", "2.1", "2.2", "3.0"]);
  });

  it("keeps the earlier versions: the new one is current, the older are replaced, and each keeps its own copy and link", async () => {
    const id = await newPolicy();
    const first = await draftWithCopy(id, { submitBy: "owner", name: "first.pdf" });
    await approve("admin", id, first);
    const second = await draftWithCopy(id, { submitBy: "owner", name: "second.pdf" });
    await approve("admin", id, second, "MINOR");
    const view = await loadPolicyView({ id: users.admin, role: "ADMIN" }, id);
    expect(view?.current).toMatchObject({ id: second, label: "1.1", copy: { fileName: "second.pdf" } });
    expect(view?.approved.map((v) => [v.label, v.status, v.copy?.fileName])).toEqual([
      ["1.1", "CURRENT", "second.pdf"],
      ["1.0", "SUPERSEDED", "first.pdf"],
    ]);
  });

  it("publishes on the approval day, or on a later day the approver sets, and never earlier", async () => {
    const id = await newPolicy();
    const today = new Date();
    const day = (offset: number) => dayOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset)));
    const versionId = await draftWithCopy(id, { submitBy: "owner" });
    const before = await snapshot(id);
    expect((await approve("admin2", id, versionId, "MAJOR", { publishedOn: day(-1) })).status).toBe(400);
    expect((await approve("admin2", id, versionId, "MAJOR", { publishedOn: day(400) })).status).toBe(400);
    expect(await snapshot(id)).toEqual(before);
    expect((await approve("admin2", id, versionId, "MAJOR", { publishedOn: day(3) })).status).toBe(200);
    const version = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: versionId } });
    expect(dayOf(version.publishedOn!)).toBe(day(3));
    expect(dayOf(version.approvedAt!)).toBe(day(0));

    // A later version can't be published before an earlier one.
    const next = await draftWithCopy(id, { submitBy: "owner" });
    const afterFirst = await snapshot(id);
    expect((await approve("admin2", id, next, "MINOR", { publishedOn: day(1) })).status).toBe(400);
    expect(await snapshot(id)).toEqual(afterFirst);
    expect((await approve("admin2", id, next, "MINOR", { publishedOn: day(3) })).status).toBe(200);
  });
});

describe("an approved version never changes (#611)", { timeout: 30_000 }, () => {
  it("refuses every write to it: replace and remove the copy, edit, a repeated decision, submit, and leaves it as approved", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "owner" });
    expect((await approve("admin", id, versionId, "MAJOR")).status).toBe(200);
    const before = await snapshot(id);
    const eventsBefore = await events();

    expect((await putFile("admin", id, versionId, fileForm("replacement.pdf", "tampered", PDF))).status).toBe(409);
    expect((await removeFile("admin", id, versionId)).status).toBe(409);
    expect((await putFile("cm", id, versionId, fileForm("replacement.pdf", "tampered", PDF))).status).toBe(409);
    expect((await submit("admin", id, versionId)).status).toBe(409);
    expect((await approve("admin2", id, versionId, "MINOR")).status).toBe(409);
    expect((await decide("admin2", id, versionId, { decision: "SEND_BACK", reason: "too late" })).status).toBe(409);
    // The draft routes only ever touch a draft: there is none, so an edit is 404 and nothing is written.
    const patch = await PATCH_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.admin, "PATCH", { documentUrl: "https://docs.example.test/tampered", summary: "tampered" }), idCtx(id));
    expect(patch.status).toBe(404);
    expect(await snapshot(id)).toEqual(before);
    expect(await events()).toBe(eventsBefore);
  });

  it("is untouched by a new draft: the draft and its copy are separate rows", async () => {
    const id = await newPolicy();
    const approvedId = await draftWithCopy(id, { submitBy: "owner", name: "approved.pdf" });
    await approve("admin", id, approvedId);
    const approvedRow = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: approvedId }, include: { file: true } });
    const draftId = await draftWithCopy(id, { name: "draft.pdf" });
    expect(draftId).not.toBe(approvedId);
    expect((await PATCH_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.admin, "PATCH", { documentUrl: "https://docs.example.test/new-draft", summary: "new" }), idCtx(id))).status).toBe(200);
    expect(await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: approvedId }, include: { file: true } })).toEqual(approvedRow);
  });
});

describe("who reads what (#611)", { timeout: 30_000 }, () => {
  it("keeps drafts and submitted versions, and their copies, with the owner, Compliance Managers and Admins", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id);
    for (const who of ["owner", "cm", "admin"]) expect((await download(who, id, versionId)).status, `draft ${who}`).toBe(200);
    for (const who of ["viewer", "other", "reviewer"]) expect((await download(who, id, versionId)).status, `draft ${who}`).toBe(404);
    expect((await download(null, id, versionId)).status).toBe(401);
    await submit("owner", id, versionId);
    for (const who of ["owner", "cm", "admin2"]) expect((await download(who, id, versionId)).status, `submitted ${who}`).toBe(200);
    for (const who of ["viewer", "other"]) expect((await download(who, id, versionId)).status, `submitted ${who}`).toBe(404);
    // The policy doesn't exist for a reader before a version is current.
    const viewer = { id: users.viewer, role: "VIEWER" as const };
    expect(await loadPolicyView(viewer, id)).toBeNull();
    expect((await listPolicies(viewer)).some((p) => p.id === id)).toBe(false);
  });

  it("shows the current approved version, its link, copy and dates, to the policy's readers only", async () => {
    const id = await newPolicy({ readers: { audience: "ROLES", roles: ["VIEWER"] } });
    const versionId = await draftWithCopy(id, { submitBy: "owner", name: "Acceptable use.pdf" });
    await approve("admin", id, versionId);
    const viewer = { id: users.viewer, role: "VIEWER" as const };
    const view = await loadPolicyView(viewer, id);
    expect(view?.current).toMatchObject({ id: versionId, label: "1.0", status: "CURRENT", copy: { fileName: "Acceptable use.pdf", size: 17 } });
    expect(view?.current?.documentUrl).toMatch(/^https:\/\/docs\.example\.test\/aup\/v/);
    // A reader sees no draft, no submitted version, no other versions and no history.
    expect(view).toMatchObject({ draft: null, submitted: null, approved: [], history: [], canEditDraft: false });
    expect((await listPolicies(viewer)).find((p) => p.id === id)).toMatchObject({ currentLabel: "1.0", hasDraft: false, awaitingApproval: false });

    const response = await download("viewer", id, versionId);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("the approved text");
    expect(response.headers.get("Content-Type")).toBe(PDF);
    expect(response.headers.get("Content-Disposition")).toBe("attachment; filename*=UTF-8''Acceptable%20use.pdf");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");

    // Another role outside the audience can't read the policy or its copy.
    expect(await loadPolicyView({ id: users.other, role: "SYSTEM_OWNER" }, id)).toBeNull();
    expect((await download("other", id, versionId)).status).toBe(404);
    expect((await download("reviewer", id, versionId)).status).toBe(404);
  });

  it("shows a reader a later draft or submitted version of a published policy only as the old current version", async () => {
    const id = await newPolicy({ readers: { audience: "ALL_USERS" } });
    const first = await draftWithCopy(id, { submitBy: "owner", name: "one.pdf" });
    await approve("admin", id, first);
    const next = await draftWithCopy(id, { submitBy: "owner", name: "two.pdf" });
    const view = await loadPolicyView({ id: users.reviewer, role: "REVIEWER" }, id);
    expect(view?.current?.id).toBe(first);
    expect(view?.submitted).toBeNull();
    expect((await download("reviewer", id, first)).status).toBe(200);
    expect((await download("reviewer", id, next)).status).toBe(404);
    await approve("admin2", id, next, "MAJOR");
    // Once replaced, the old version's copy is for those who edit the draft only.
    expect((await download("reviewer", id, first)).status).toBe(404);
    expect((await download("reviewer", id, next)).status).toBe(200);
    expect((await download("cm", id, first)).status).toBe(200);
  });

  it("is not current before its publication day: readers see nothing, then the version once the day comes", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "owner" });
    const tomorrow = new Date(Date.now() + 86_400_000);
    await approve("admin", id, versionId, "MAJOR", { publishedOn: dayOf(tomorrow) });
    const viewer = { id: users.viewer, role: "VIEWER" as const };
    expect(await loadPolicyView(viewer, id)).toBeNull();
    expect((await download("viewer", id, versionId)).status).toBe(404);
    expect((await loadPolicyView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, id))?.approved[0]).toMatchObject({ label: "1.0", status: "SCHEDULED" });
    const later = new Date(Date.now() + 2 * 86_400_000);
    expect((await loadPolicyView(viewer, id, later))?.current).toMatchObject({ label: "1.0", status: "CURRENT" });
  });

  it("shows those who edit the draft the submitted version and who may decide it", async () => {
    const id = await newPolicy();
    const versionId = await draftWithCopy(id, { submitBy: "admin" });
    const asSubmitter = await loadPolicyView({ id: users.admin, role: "ADMIN" }, id);
    expect(asSubmitter?.submitted).toMatchObject({ id: versionId, status: "AWAITING", label: null, canDecide: false, submittedByName: "Test 611 admin" });
    expect((await loadPolicyView({ id: users.admin2, role: "ADMIN" }, id))?.submitted?.canDecide).toBe(true);
    expect((await loadPolicyView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, id))?.submitted?.canDecide).toBe(false);
    expect((await loadPolicyView({ id: users.owner, role: "SYSTEM_OWNER" }, id))?.awaitingApproval).toBe(true);
  });
});

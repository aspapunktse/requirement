import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { draftAccessRefusal } from "@/lib/organization-policies";
import { attachCopy, loadVersionFile, removeCopy } from "@/lib/organization-policy-approval";
import { checkDocumentFile, DOCUMENT_FILE_TOO_LARGE, MAX_DOCUMENT_FILE_BYTES } from "@/lib/system-document-file";

type Ctx = { params: Promise<{ id: string; versionId: string }> };

/** Room for the multipart envelope around a file at the cap, so an oversized body is refused before it is read. */
const ENVELOPE_ALLOWANCE = 64 * 1024;

/**
 * Downloads the retained copy of a policy version (#611). The policy's owner, Compliance Managers and Admins can download the copy of
 * any version; the policy's readers only the current one. 404 for anyone else, so a policy or version they can't read does not exist
 * for them. Always an attachment with the stored content type and `nosniff`, never inline, so an uploaded HTML or SVG file can't run
 * on this origin (the same headers as a Document Requirement's file).
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await params;
  const file = await loadVersionFile(auth.user, id, versionId);
  if (!file) return NextResponse.json({ error: "No copy found" }, { status: 404 });
  const encodedName = encodeURIComponent(file.fileName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

/**
 * Attaches or replaces the retained copy of a draft version: `multipart/form-data` with the field `file`, under the Document
 * Requirement file rules (4 MB, the same types: 413, 415 and 400 as there). The policy's owner, Compliance Managers and Admins
 * (403 otherwise, checked before the body is read). A submitted or approved version's copy never changes: 409, nothing changes.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await params;
  const refusal = await draftAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_DOCUMENT_FILE_BYTES + ENVELOPE_ALLOWANCE) return NextResponse.json({ error: DOCUMENT_FILE_TOO_LARGE }, { status: 413 });
  const form = await request.formData().catch(() => null);
  const entry = form?.get("file");
  // A file entry, not a string (checked by shape: `File` differs between runtimes).
  if (!entry || typeof entry === "string" || typeof entry.arrayBuffer !== "function") return NextResponse.json({ error: 'Send the file as multipart/form-data in the field "file".' }, { status: 400 });
  const checked = checkDocumentFile(entry);
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: checked.status });
  const data = Buffer.from(await entry.arrayBuffer());
  if (data.length > MAX_DOCUMENT_FILE_BYTES) return NextResponse.json({ error: DOCUMENT_FILE_TOO_LARGE }, { status: 413 });

  const result = await attachCopy(auth.user, id, versionId, { fileName: entry.name, contentType: checked.contentType, data });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ replaced: result.replaced });
}

/** Removes the retained copy of a draft (404 when it has none). The same people as the upload; a submitted or approved version's copy can't be removed (409). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await params;
  const refusal = await draftAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  const result = await removeCopy(auth.user, id, versionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ removed: true });
}

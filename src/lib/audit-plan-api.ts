import { NextResponse } from "next/server";
import type { Outcome } from "@/lib/audit-plans";

/** The JSON of a request body, or null when it isn't JSON (the route's zod schema then refuses it with 400). */
export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

/** 400 with the schema's first message. */
export function invalidBody(issues: { message: string }[]) {
  return NextResponse.json({ error: issues[0]?.message ?? "Invalid request" }, { status: 400 });
}

/** The status and message of an outcome that is not `ok`: 404, 409 or 400. */
export function refusalResponse(outcome: Exclude<Outcome<unknown>, { kind: "ok" }>) {
  if (outcome.kind === "not-found") return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ error: outcome.message }, { status: outcome.kind === "conflict" ? 409 : 400 });
}

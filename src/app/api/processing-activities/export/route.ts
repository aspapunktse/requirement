import { NextRequest } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { csvFilename, csvResponse } from "@/lib/csv";
import { loadProcessingRegisterExport } from "@/lib/processing-activities";
import { processingRegisterCsv } from "@/lib/processing-register-csv";

/**
 * The processing register as a CSV download (#648). Any signed-in User asks, and the file holds exactly the activities
 * `GET /api/processing-activities` returns for them (the same access filter, not a second one), with only the Systems they can see.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return csvResponse(processingRegisterCsv(await loadProcessingRegisterExport(auth.user)), csvFilename(["processing-register"], new Date()));
}

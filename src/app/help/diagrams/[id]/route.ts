import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { isHelpDiagramId } from "../../help-diagrams";

const directory = join(process.cwd(), "docs", "help-diagrams");
const sceneSlot = /(<script type="application\/json" id="sketchy-scene">)[\s\S]*?(<\/script>)/;
const policy = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'sha256-ReluPeZ6B3tDgwHuKdaNg+PIjOqYp3aDtlEuUPY4iRk='",
  "style-src 'unsafe-inline'",
  "font-src data:",
  "img-src data: blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join("; ");

// The offline viewer is designed for a full browser tab. Keep its step
// controls above the scrolling canvas when it is embedded in the guide.
const embeddedStyles = `<style>
  :root body { display: flex; flex-direction: column; height: 100dvh; padding: 8px; }
  #app { width: 100%; flex: 1; min-height: 0; }
  #app .frame { display: flex; flex-direction: column; height: 100%; }
  #app .toolbar, #app .drawbar { display: none; }
  #app .stepper { order: -1; flex-shrink: 0; border-top: 0; border-bottom: 1.5px dashed var(--line); }
  #app .canvas { flex: 1; min-height: 0; }
  #app .canvas > svg { min-width: 0 !important; }
  .diagram-zoom { display: none; }
  @media (max-width: 680px) {
    .diagram-zoom { display: flex; align-items: center; gap: 6px; padding: 0 4px 4px; }
    :root body:has(#diagram-zoom:checked) #app .canvas > svg { width: 600px; max-width: none !important; margin-inline: 0; }
    #app .stepper { gap: 5px; padding: 8px; }
    #app .stepper > button { padding-inline: 8px; }
  }
</style>`;
const embeddedControls = `<label class="diagram-zoom"><input type="checkbox" id="diagram-zoom"> Enlarge drawing</label>`;

export async function GET(request: NextRequest, { params }: RouteContext<"/help/diagrams/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await params;
  if (!isHelpDiagramId(id)) return new Response(null, { status: 404 });

  const [template, scene] = await Promise.all([
    readFile(join(directory, "sketchy-viewer.html"), "utf8"),
    readFile(join(directory, `${id}.json`), "utf8"),
  ]);
  // Apply the same escaping as Sketchy's standalone exporter: scene text
  // must never close the inert JSON script element.
  const html = template
    .replace(/\r\n/g, "\n")
    .replace(sceneSlot, (_, open, close) => open + scene.replace(/</g, "\\u003c") + close)
    .replace("</head>", embeddedStyles + "</head>")
    .replace("<body>", "<body>" + embeddedControls);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": policy,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

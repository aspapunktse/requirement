const diagrams = {
  "control-applicability": "Which Controls apply to a System?",
  "staged-evaluation": "Staged evaluation with Standard and Enhanced paths",
  "check-up-handoff": "Who acts on a Check-up?",
} as const;

export type HelpDiagramId = keyof typeof diagrams;

export function isHelpDiagramId(id: string): id is HelpDiagramId {
  return Object.hasOwn(diagrams, id);
}

export function diagramFromImage(src: unknown) {
  const id = typeof src === "string" ? /^\/help-diagrams\/([a-z-]+)\.svg$/.exec(src)?.[1] : undefined;
  return id && isHelpDiagramId(id) ? { id, title: diagrams[id] } : null;
}

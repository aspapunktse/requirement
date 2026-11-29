"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { HelpDiagramId } from "./help-diagrams";

export function HelpDiagram({ id, title }: { id: HelpDiagramId; title: string }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={`${open ? "Close" : "Explore"} diagram — ${title}`}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        {open ? "Close diagram" : "Explore diagram"}
      </Button>
      <div id={panelId} hidden={!open}>
        {open && (
          <iframe
            className="help-diagram-frame"
            src={`/help/diagrams/${id}`}
            title={title}
            sandbox="allow-scripts"
          />
        )}
      </div>
    </>
  );
}

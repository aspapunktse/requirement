"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A modal `<dialog>` that is open for as long as it is mounted. Escape and a click on the backdrop ask to close, and focus
 * goes back to what had it when the dialog opened. jsdom has no `showModal`, so there it is a plain open dialog.
 */
export function AdminDialog({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    return () => {
      const target = opener.current;
      setTimeout(() => {
        if (!dialog.isConnected && target?.isConnected) target.focus();
      }, 0);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        // A browser fires `cancel` for Escape on a modal dialog; this covers a dialog opened without `showModal`.
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

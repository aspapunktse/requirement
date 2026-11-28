"use client";

/** The Changes page's on-screen "Print / Save as PDF" button (hidden in print). */
export function PrintButton() {
  return (
    <button type="button" className="hc-btn rc-screen-only" onClick={() => window.print()}>
      Print / Save as PDF
    </button>
  );
}

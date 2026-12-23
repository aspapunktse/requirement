"use client";

import { useState } from "react";

/** A prefilled request with a Copy button. Nothing is sent; the message stays selectable if the clipboard can't be used. */
export function CopyMessage({ message }: { message: string }) {
  const [result, setResult] = useState("");

  async function copy() {
    setResult("");
    try {
      // `navigator.clipboard` is missing on an insecure origin; calling it then throws, which lands in the catch too.
      await navigator.clipboard.writeText(message);
      setResult("Message copied. Nothing was sent.");
    } catch {
      setResult("Could not copy. Select the message above and copy it yourself. Nothing was sent.");
    }
  }

  return (
    <>
      <p className="ax-msg">{message}</p>
      <div className="ax-copy">
        <button type="button" className="hc-btn primary" onClick={copy}>
          Copy message
        </button>
        <span className="ax-copied" aria-live="polite">
          {result}
        </span>
      </div>
    </>
  );
}

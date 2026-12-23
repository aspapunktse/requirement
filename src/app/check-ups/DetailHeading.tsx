"use client";

import { useEffect, useRef } from "react";
import { takePicked } from "./focus-on-pick";

export function DetailHeading({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takePicked()) ref.current?.focus({ preventScroll: false });
  }, []);
  return (
    <h2 id={id} ref={ref} tabIndex={-1}>
      {children}
    </h2>
  );
}

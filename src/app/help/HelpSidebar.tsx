"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function HelpSidebar({ currentHref, children }: { currentHref: string; children: ReactNode }) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (!nav || !current) return;

    const viewport = nav.getBoundingClientRect();
    const link = current.getBoundingClientRect();
    if (link.top < viewport.top || link.bottom > viewport.bottom) {
      nav.scrollTop += (link.top + link.bottom - viewport.top - viewport.bottom) / 2;
    }
  }, [currentHref]);

  return <nav ref={navRef} className="hc-card help-sidebar" aria-label="Help guides">{children}</nav>;
}

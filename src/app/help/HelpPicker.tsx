"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { FormEvent } from "react";
import type { HelpCatalog } from "./help-content";

export function HelpPicker({ catalog, currentHref }: { catalog: HelpCatalog; currentHref: string }) {
  const router = useRouter();

  function openGuide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const href = new FormData(event.currentTarget).get("guide");
    if (typeof href !== "string" || href === currentHref) return;
    const isGuide = catalog.some((section) => section.href === href ||
      section.groups.some((group) => group.guides.some((guide) => guide.href === href)));
    if (href === "/help" || isGuide) router.push(href);
  }

  return (
    <form className="hc-card help-picker" onSubmit={openGuide}>
      <label htmlFor="help-guide">Browse Help</label>
      <select id="help-guide" name="guide" defaultValue={currentHref}>
        <option value="/help">Help catalog</option>
        {catalog.map(({ href, title, groups }) => (
          <optgroup key={href} label={title}>
            <option value={href}>{title} index</option>
            {groups.flatMap(({ guides }) => guides).map((guide) => (
              <option key={guide.href} value={guide.href}>{guide.title}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <Button type="submit">Open</Button>
    </form>
  );
}

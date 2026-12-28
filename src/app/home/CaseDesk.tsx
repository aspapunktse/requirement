"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { StatusChip } from "@/components/ui/StatusChip";
import { ADMIN_PAGES, navSectionsFor, type NavKey } from "@/components/app-nav";
import { usePagePalette } from "@/components/PaletteProvider";
import { paletteItems } from "@/components/JumpPalette";
import type { HomeTask, HomeView } from "@/components/home-types";
import { SHOW_ACTIVITY, SHOW_JUMP_PALETTE } from "./home-config";
import { ago } from "./home-format";
import { nextSteps } from "./next-steps";
import { visibleTasks } from "./task-order";
import { HomeLayoutSwitch } from "./HomeLayoutSwitch";
import "./case-desk.css";

/** How many rows a list shows before "Show all". */
const LIST_LIMIT = 8;

/** One line per area of the app, from the design (`public/design/landing/home-data.js`). */
export const AREA_DESCRIPTIONS: Record<Exclude<NavKey, "home">, string> = {
  systems: "Every system and cloud solution, and whether it is approved",
  "information-types": "What you can store, and where it may go",
  "document-requirements": "Which documents a System must have",
  frameworks: "The standards we are held to, such as ISO 27001",
  controls: "What each rule asks of a System or the Organization",
  soa: "Which Controls apply to us, and why",
  boundaries: "Which Systems each certificate covers",
  "business-risk-owner": "Open Risks in the part you answer for",
  risks: "What could go wrong, and who decides on it",
  "check-ups": "Questions that test if a Control still works",
  "internal-audits": "Planned reviews of how well we follow the rules",
  "corrective-actions": "Fixes that an audit asked for",
  help: "How the app works, and what the words mean",
  admin: "Users, groups, catalogs and settings",
};

/** A single sentence reads as a label: no trailing period. */
const asLabel = (text: string) => text.replace(/^([^.]*)\.$/, "$1");

/**
 * The new Home, "Case desk" (design proposal D, #721): the user's tasks beside the open one, then shortcuts,
 * every area of the app and the role's figures. Read-only: the one button on a task opens its own page.
 * Opt-in per browser; today's Home (`HomeCommandCenter`) stays the default.
 */
export function CaseDesk({ view }: { view: HomeView }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const openRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const { tasks, tiles, role } = view;
  const ordered = useMemo(() => visibleTasks(tasks, { kind: "", q: "", sort: "lane" }), [tasks]);
  const queue = ordered.filter((task) => task.lane === "you");
  const waiting = ordered.filter((task) => task.lane === "waiting");
  const soon = ordered.filter((task) => task.lane === "soon");
  const selected = queue.find((task) => task.id === selectedId) ?? queue[0];
  const reads = !selected && role === "VIEWER";
  const title = queue.length ? `${queue.length} ${queue.length === 1 ? "task" : "tasks"} for you` : reads ? "Find what you need" : "No tasks for you right now";

  const pageItems = useMemo(() => (SHOW_JUMP_PALETTE ? paletteItems(tasks, tiles, "") : []), [tasks, tiles]);
  usePagePalette({ items: pageItems });

  /** Opens a task and brings it into view; on one column, where it sits above the queue, focus follows. */
  function choose(id: string) {
    flushSync(() => setSelectedId(id));
    const panel = openRef.current;
    if (!panel) return;
    const oneColumn = window.matchMedia?.("(max-width: 900px)").matches ?? false;
    if (oneColumn || panel.getBoundingClientRect().top < 0) panel.scrollIntoView?.({ block: "start" });
    if (oneColumn) titleRef.current?.focus({ preventScroll: true });
  }

  /** The first `LIST_LIMIT` items of a list, and the button that shows the rest. */
  function capped<T>(key: string, items: T[], render: (shown: T[], id: string) => React.ReactNode) {
    const open = expanded.includes(key);
    const id = `cd-${key}`;
    return (
      <>
        {render(open ? items : items.slice(0, LIST_LIMIT), id)}
        {items.length > LIST_LIMIT && (
          <button
            type="button"
            className="cd-more"
            aria-expanded={open}
            aria-controls={id}
            onClick={(event) => {
              const button = event.currentTarget;
              flushSync(() => setExpanded(open ? expanded.filter((k) => k !== key) : [...expanded, key]));
              // Collapsing pulls the button up by all the hidden rows; keep it on screen.
              if (open) button.scrollIntoView?.({ block: "nearest" });
            }}
          >
            {open ? "Show fewer" : `Show all ${items.length}`}
          </button>
        )}
      </>
    );
  }

  const taskLinks = (key: string, heading: string, items: HomeTask[]) => (
    <section aria-labelledby={`cd-${key}-h`}>
      <h2 id={`cd-${key}-h`}>{heading}</h2>
      {capped(key, items, (shown, id) => (
        <ul id={id} className="cd-plain cd-ruled">
          {shown.map((task) => (
            <li key={task.id}>
              <Link href={task.href}>
                <b>{task.title}</b>
                <span className="cd-small">
                  {task.status}
                  {task.subtitle ? ` · ${task.subtitle}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );

  const shortcuts = (
    <ul className="cd-plain cd-ruled">
      {tiles.map((tile) => (
        <li key={tile.href}>
          <Link href={tile.href}>
            <b>{tile.title}</b>
            <span className="cd-small">{asLabel(tile.description)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  const sections = navSectionsFor(role)
    .map((section) => ({ ...section, items: section.items.filter((item) => item.key !== "home") }))
    .filter((section) => section.items.length > 0);
  const area = (item: (typeof sections)[number]["items"][number]) => (
    <li key={item.key}>
      {/* Admin has no page of its own: its first one, the header's Admin menu lists the rest. */}
      <Link href={item.href ?? ADMIN_PAGES[0].href}>
        <b>{item.title ?? item.label}</b>
        <span className="cd-small">{AREA_DESCRIPTIONS[item.key as Exclude<NavKey, "home">]}</span>
      </Link>
    </li>
  );

  const steps = selected ? nextSteps(selected) : [];

  return (
    <div className="cd" data-page-id={`HOME . ${view.roleLabel.toUpperCase()}`}>
      <div className="cd-head">
        <h1>{title}</h1>
        <p>{!selected && !reads ? "New tasks open here. Until then, these are the pages you use most" : asLabel(view.lede)}</p>
        {view.scope && <p>Scope: {view.scope}</p>}
        <HomeLayoutSwitch toNew={false} className="cd-back" />
      </div>

      <div className="cd-desk">
        <div className="cd-side cd-pile">
          {queue.length > 0 && (
            <section aria-labelledby="cd-queue-h">
              <h2 id="cd-queue-h">For you to do</h2>
              {capped("queue", queue, (shown, id) => (
                <ul id={id} className="cd-queue">
                  {shown.map((task) => (
                    <li key={task.id}>
                      <button type="button" aria-current={task.id === selected?.id ? "true" : undefined} onClick={() => choose(task.id)}>
                        <b>{task.title}</b>
                        <span className="cd-meta">
                          <span className="cd-small cd-clip">{task.subtitle ?? task.kind}</span>
                          {task.days !== null && <span className="cd-small">{ago(task.days)}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </section>
          )}
          {waiting.length > 0 && taskLinks("waiting", "Waiting for someone else", waiting)}
          {queue.length === 0 && waiting.length === 0 && (
            <section aria-labelledby="cd-can-h">
              <h2 id="cd-can-h">What you can do here</h2>
              <p className="cd-small cd-inset">{asLabel(view.lede)}</p>
            </section>
          )}
        </div>

        <div className="cd-right">
          <div className="cd-now">
            {selected ? (
              <section className="cd-sheet cd-open" ref={openRef} aria-labelledby="cd-open-h">
                <header>
                  <div>
                    <h2 id="cd-open-h" ref={titleRef} tabIndex={-1}>
                      {selected.title}
                    </h2>
                    <p className="cd-small">{selected.kind}</p>
                  </div>
                  <StatusChip tone={selected.tone}>{selected.status}</StatusChip>
                </header>
                {(selected.subtitle || selected.days !== null) && (
                  <dl className="cd-facts">
                    {selected.subtitle && (
                      <div>
                        <dt>About</dt>
                        <dd>{selected.subtitle}</dd>
                      </div>
                    )}
                    {selected.days !== null && (
                      <div>
                        <dt>Last changed</dt>
                        <dd>{ago(selected.days)}</dd>
                      </div>
                    )}
                  </dl>
                )}
                <div>
                  <Link href={selected.href} className="cd-btn" aria-label={`${selected.action}: ${selected.title}`}>
                    {selected.action}
                  </Link>
                </div>
                {steps.length > 0 && (
                  <div className="cd-after">
                    <h3>What happens next</h3>
                    <ol className="cd-path">
                      {steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </section>
            ) : (
              <section className="cd-sheet cd-lead" aria-labelledby="cd-lead-h">
                <h2 id="cd-lead-h" className="sr-only">
                  {view.roleLabel} shortcuts
                </h2>
                {shortcuts}
              </section>
            )}
          </div>

          <section className="cd-areas" aria-labelledby="cd-areas-h">
            <h2 id="cd-areas-h">All areas</h2>
            <div className="cd-sheet cd-map">
              {sections
                .filter((section) => section.label)
                .map((section) => (
                  <div key={section.label}>
                    <h3>{section.label}</h3>
                    <ul className="cd-plain">{section.items.map(area)}</ul>
                  </div>
                ))}
              <ul className="cd-plain cd-rest">{sections.filter((section) => !section.label).flatMap((section) => section.items).map(area)}</ul>
            </div>
          </section>
        </div>

        <div className="cd-side cd-often">
          {selected && (
            <section aria-labelledby="cd-shortcuts-h">
              <h2 id="cd-shortcuts-h">{view.roleLabel} shortcuts</h2>
              {shortcuts}
            </section>
          )}
        </div>

        <div className="cd-low">
          {view.stats.length > 0 && (
            <section aria-labelledby="cd-figures-h">
              <h2 id="cd-figures-h">Your figures</h2>
              <ul className="cd-rows">
                {view.stats.map((stat) => (
                  <li key={stat.label}>
                    <span>{stat.label}</span>
                    <span>{stat.value}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {soon.length > 0 && taskLinks("soon", "Coming up", soon)}
          {SHOW_ACTIVITY && (
            <section aria-labelledby="cd-changes-h">
              <h2 id="cd-changes-h">Latest changes</h2>
              {view.activity.length === 0 ? (
                <p className="cd-small">Nothing changed in the last two weeks</p>
              ) : (
                <ul className="cd-rows">
                  {view.activity.map((item) => (
                    <li key={item.id}>
                      <span>
                        <b>{item.who}</b> {item.what}
                        {item.target && (
                          <>
                            {" · "}
                            {item.href ? <Link href={item.href}>{item.target}</Link> : item.target}
                          </>
                        )}
                      </span>
                      <span>{ago(item.days)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

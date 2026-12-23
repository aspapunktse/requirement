import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { navItemsFor, type NavKey } from "@/components/app-nav";
import { RoleChecker } from "@/components/RoleChecker";
import { ACCESS_PAGES, ALL_ROLES, HELP_GUIDES, type AccessPage, type AccessPageKey } from "@/components/access/access-pages";
import { isDevAuthStubEnabled } from "@/lib/acting-user";
import { ACTIVE_USER } from "@/lib/active-user";
import { POLICY_ROLE_LABEL as ROLE_LABEL } from "@/lib/organization-policy-rules";
import { prisma } from "@/lib/prisma";
import "@/app/home/home.css";
import "./access.css";
import { CopyMessage } from "./CopyMessage";

/**
 * The role-aware help page (#506, design proposal C of "access states") that stands where a page refuses: no acting user, a role that
 * may not open it, a record that isn't there (or may not be seen) and a record that is closed. A page calls `accessState(...)` and
 * returns the result; it changes no authorization decision, only what a refusal says.
 *
 * Nothing shown comes from a record: the person to ask is an active User picked by role alone (name and role, never email), and
 * `unavailable`, the one answer for "missing or forbidden", names nobody at all.
 */

type Viewer = { id: string; name: string; role: UserRole };
type Back = { href: string; label: string };
type Common = {
  page: AccessPageKey;
  /** Replaces the standard explanation. */
  text?: string;
  /** A link back to where the reader came from, beside Home. */
  back?: Back;
  /** Inside a detail pane that already has a page heading. */
  embedded?: boolean;
};

export type AccessStateProps = Common &
  (
    | { state: "no-user" }
    | { state: "role"; user: Viewer; path: string }
    /** The record is not there. Only where the page already tells missing from forbidden. */
    | { state: "missing"; user: Viewer; path: string; thing: string }
    /** One answer for missing and forbidden: the page doesn't tell which, and names nobody. */
    | { state: "unavailable"; user: Viewer | null; thing: string; title?: string }
    /** Exists but can't be changed or shown. `askRoles` can undo it, "nobody" means it is final, left out means there's nothing to ask for. */
    | { state: "closed"; user: Viewer; path: string; title: string; text: string; askRoles?: readonly UserRole[] | "nobody" }
  );

/** How many "Meanwhile" links, and which come first (role-specific work, then what everyone uses). */
const MEANWHILE_LIMIT = 4;
const MEANWHILE_ORDER: NavKey[] = ["business-risk-owner", "corrective-actions", "systems", "controls", "check-ups", "internal-audits", "risks"];

function meanwhileLinks(role: UserRole, current: NavKey) {
  const rank = (key: NavKey) => (MEANWHILE_ORDER.indexOf(key) + 1 || MEANWHILE_ORDER.length + 1);
  return navItemsFor(role)
    .flatMap((item) => (item.href && item.key !== "home" && item.key !== "help" && item.key !== current ? [{ key: item.key, href: item.href, label: item.title ?? item.label }] : []))
    .sort((a, b) => rank(a.key) - rank(b.key))
    .slice(0, MEANWHILE_LIMIT);
}

/** The first active User in one of `roles` (oldest account, then id), never the reader. Name and role only. */
function findPerson(roles: readonly UserRole[], exceptId: string) {
  return prisma.user.findFirst({
    where: { ...ACTIVE_USER, role: { in: [...roles] }, id: { not: exceptId } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { name: true, role: true },
  });
}

const orList = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`);
const andList = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");

function wording(props: AccessStateProps, page: AccessPage): { title: string; text: string } {
  switch (props.state) {
    case "no-user":
      return isDevAuthStubEnabled()
        ? { title: "Choose who you are acting as", text: "Nobody is acting yet, so there is nothing to show. Pick a user to act as first. The page then opens with the view for their role." }
        : { title: "Sign in to continue", text: "You are not signed in, so there is nothing to show. Sign in to open the page." };
    case "role":
      return {
        title: `${page.title} is ${page.roles.length === 1 ? "work for one role" : "for a few roles"}`,
        text: `${props.text ?? `Only ${andList(page.roles.map((role) => `${ROLE_LABEL[role]}s`))} can ${page.does}.`} You are acting as ${ROLE_LABEL[props.user.role]}. That is on purpose, not a fault with your account.`,
      };
    case "missing":
      return { title: `${props.thing} not found`, text: props.text ?? "It was probably deleted, or the link is old." };
    case "unavailable":
      return { title: props.title ?? `This ${props.thing} is not available to you`, text: props.text ?? "Either it doesn't exist or you can't see it. For privacy the page doesn't say which." };
    case "closed":
      return { title: props.title, text: props.text };
  }
}

export async function accessState(props: AccessStateProps) {
  const page: AccessPage = ACCESS_PAGES[props.page];
  const { title, text } = wording(props, page);
  const user = props.state === "no-user" ? null : props.user;

  // Whom to ask: by role alone. `unavailable` never asks, so it can't hint at a record.
  const askRoles =
    props.state === "role" ? page.roles : props.state === "missing" ? (page.ask ?? (page.roles.length < ALL_ROLES.length ? page.roles : null)) : props.state === "closed" && props.askRoles !== "nobody" ? (props.askRoles ?? null) : null;
  const person = askRoles && user ? await findPerson(askRoles, user.id) : null;
  const path = "path" in props ? props.path : "";
  const need = props.state === "closed" ? "have this reopened" : page.does;
  const message = person && user ? `Hi ${person.name.split(/\s+/)[0]}, I'm ${user.name} (${ROLE_LABEL[user.role]}). I need to ${need}. Could you help, or do it for me? Page: ${path}` : null;

  const guide = user ? { href: `/help/${page.help}`, title: HELP_GUIDES[page.help] } : null;
  const links = user ? meanwhileLinks(user.role, page.nav) : [];
  const Title = props.embedded ? "h2" : "h1";

  return (
    <div className={props.embedded ? "hc ax ax-embedded" : "hc ax"}>
      <div className={user ? "ax-help" : "ax-help single"}>
        <article className="hc-card">
          <div className="hc-card-b ax-body">
            <div role="status" className="ax-body">
              <Title className="ax-title">{title}</Title>
              <p className="ax-muted">{text}</p>
            </div>
            {askRoles && (
              <section className="ax-body ax-who" aria-label={props.state === "closed" ? "Who can reopen it" : "Who can do this"}>
                <h2>{props.state === "closed" ? "Who can reopen it" : "Who can do this"}</h2>
                {person ? (
                  <div className="ax-person">
                    <span className="hc-av" aria-hidden="true">
                      {initials(person.name)}
                    </span>
                    <span>
                      <b>{person.name}</b>
                      <small>{ROLE_LABEL[person.role]}</small>
                    </span>
                  </div>
                ) : (
                  <p>Someone with the role {orList(askRoles.map((role) => ROLE_LABEL[role]))}.</p>
                )}
                {message && <CopyMessage message={message} />}
              </section>
            )}
            {props.state === "closed" && props.askRoles === "nobody" && (
              <section className="ax-body ax-who" aria-label="Who can reopen it">
                <h2>Who can reopen it</h2>
                <p>Nobody. This is final.</p>
              </section>
            )}
            {!user &&
              (isDevAuthStubEnabled() ? (
                <div className="ax-chooser">
                  <RoleChecker stayOnPage />
                </div>
              ) : (
                // "/" holds the app's sign-in (Microsoft Entra). No User is listed to someone who isn't signed in.
                <p>
                  <Link href="/">Sign in</Link>
                </p>
              ))}
            {!user && props.back && (
              <p>
                <Link href={props.back.href}>{props.back.label}</Link>
              </p>
            )}
          </div>
        </article>
        {user && (
          <aside className="hc-card" aria-label="What you can do meanwhile">
            <div className="hc-card-b ax-body">
              {links.length > 0 && (
                <>
                  <h2>Meanwhile, {ROLE_LABEL[user.role]} can</h2>
                  <ul className="ax-links">
                    {links.map((link) => (
                      <li key={link.key}>
                        <Link href={link.href}>Open {link.label}</Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {guide && (
                <Link className="ax-guide" href={guide.href}>
                  <b>Guide: {guide.title}</b>
                  <small>How this works, step by step</small>
                </Link>
              )}
              <div className="ax-actions">
                {props.back && (
                  <Link className="hc-btn" href={props.back.href}>
                    {props.back.label}
                  </Link>
                )}
                <Link className="hc-btn" href="/home">
                  Back to Home
                </Link>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

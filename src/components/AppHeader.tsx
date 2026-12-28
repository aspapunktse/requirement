"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "@/components/HomeGraphics";
import { JumpPalette, usePaletteToggle, type PaletteItem } from "@/components/JumpPalette";
import type { PublicUser } from "@/lib/acting-user";
import { ADMIN_PAGES, GO_TO_GROUP, currentNavKey, goToPaletteItems, navItemsFor, navSectionsFor, type NavItem, type NavSection } from "@/components/app-nav";
import { fitNavItems } from "@/components/nav-fit";
import { usePageRegistration, type PageRegistration } from "@/components/PaletteProvider";
import { RoleSwitcher, UserChip } from "@/components/RoleSwitcher";
import { ModeSwitch } from "@/components/ModeSwitch";
import { ThemeMenu, useSavedPalette } from "@/components/ThemeMenu";
import { useExclusivePopover } from "@/components/useExclusivePopover";
import { PALETTES, getPalette, savePalette } from "@/lib/palette";

/** The palette group of the "Theme: <name>" commands (#286). */
const THEME_GROUP = "Theme";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rg-accent";
const NAV_ITEM = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2.5 py-1.5 text-[13.5px] font-semibold text-rg-muted transition-colors motion-reduce:transition-none hover:bg-rg-accent-soft hover:text-rg-ink aria-[current=page]:bg-rg-accent-soft aria-[current=page]:font-bold aria-[current=page]:text-rg-accent ${FOCUS}`;
const BUTTON = `inline-flex items-center gap-2 rounded-[10px] border border-rg-control bg-rg-surface px-2.5 py-1.5 text-[13.5px] font-semibold text-rg-ink hover:border-rg-accent ${FOCUS}`;
const PANEL =
  "absolute top-[calc(100%+8px)] z-40 grid gap-0.5 rounded-[14px] border border-rg-line bg-rg-surface p-1.5 shadow-[var(--rg-shadow-popover)]";
const PANEL_LINK = `flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-semibold text-rg-ink hover:bg-rg-accent-soft aria-[current=page]:bg-rg-accent-soft aria-[current=page]:text-rg-accent ${FOCUS}`;

/**
 * A disclosure popover: a button with aria-expanded and a panel of links. One popover open at a time (see
 * `useExclusivePopover`), closed by an outside click, Escape (focus goes back to the button), picking a link, or
 * tabbing out of it.
 */
function PopoverMenu({
  id,
  label,
  current,
  buttonClassName,
  panelClassName,
  children,
}: {
  id: string;
  label: ReactNode;
  current?: boolean;
  buttonClassName: string;
  panelClassName: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useExclusivePopover(id, open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        data-menu-id={id}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-current={current ? "page" : undefined}
        onClick={() => setOpen((value) => !value)}
        className={buttonClassName}
      >
        {label}
      </button>
      {open && (
        <div
          id={panelId}
          className={panelClassName}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function Chevron() {
  return (
    <span aria-hidden className="text-[10px] text-rg-muted">
      ▾
    </span>
  );
}

function MenuLink({ href, label, current, icon }: { href: string; label: string; current: boolean; icon?: NavItem["icon"] }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={PANEL_LINK}>
      {icon && <Icon name={icon} size={16} />}
      {label}
    </Link>
  );
}

const onAdminPage = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

function AdminPageLinks({ pathname }: { pathname: string }) {
  return ADMIN_PAGES.map((page) => <MenuLink key={page.href} href={page.href} label={page.label} current={onAdminPage(pathname, page.href)} />);
}

/** A heading in the compact menu; `plain` is the sentence-case one of the grouped navigation (#721). */
const MENU_LABEL = "text-[11px] font-bold tracking-wider text-rg-muted uppercase";
const PLAIN_MENU_LABEL = "text-[13px] font-semibold text-rg-muted";

/** The Admin pages under an "Admin" heading, in a menu that lists other pages too. */
function AdminGroup({ pathname, plain }: { pathname: string; plain?: boolean }) {
  return (
    <nav aria-label="Admin pages" className="mt-1 grid gap-0.5 border-t border-rg-line pt-1">
      <span className={`px-2.5 pt-1 pb-0.5 ${plain ? PLAIN_MENU_LABEL : MENU_LABEL}`}>Admin</span>
      <AdminPageLinks pathname={pathname} />
    </nav>
  );
}

/** A main item's content; Admin, which opens a menu, has the caret. */
function ItemLabel({ item }: { item: NavItem }) {
  return (
    <>
      <Icon name={item.icon} size={16} />
      {item.label}
      {!item.href && <Chevron />}
    </>
  );
}

function AdminMenu({ item, current, pathname }: { item: NavItem; current: boolean; pathname: string }) {
  return (
    <PopoverMenu
      id="admin-menu"
      current={current}
      buttonClassName={`${NAV_ITEM} cursor-pointer`}
      panelClassName={`${PANEL} left-0 w-64`}
      label={<ItemLabel item={item} />}
    >
      <nav aria-label="Admin pages" className="grid gap-0.5">
        <AdminPageLinks pathname={pathname} />
      </nav>
    </PopoverMenu>
  );
}

function MoreLabel() {
  return (
    <>
      More
      <Chevron />
    </>
  );
}

const subscribeNever = () => () => {};
/** Whether the widths can be measured: never on the server, so the server's HTML and hydration agree. */
const useCanMeasure = () =>
  useSyncExternalStore(subscribeNever, () => typeof ResizeObserver !== "undefined", () => false);

/** The space between inline items (`gap-x-0.5`). */
const NAV_GAP = 2;

/**
 * The inline main navigation, shown from 1401px (#697): as many items as fit its width, the rest under "More".
 * Widths come from a hidden copy of every item, so an item under "More" can come back. Until measured (the
 * server's HTML) all items are there, and those that don't fit wrap onto a clipped second line, which shows
 * if focus gets into it, so the page never scrolls sideways and focus is never invisible.
 */
function MainNav({ items, currentKey, pathname }: { items: NavItem[]; currentKey: string | null; pathname: string }) {
  const navRef = useRef<HTMLElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const canMeasure = useCanMeasure();
  const [fitting, setFitting] = useState<number | null>(null);
  const itemKeys = items.map((item) => item.key).join();

  useLayoutEffect(() => {
    const nav = navRef.current;
    const copy = copyRef.current;
    if (!canMeasure || !nav || !copy) return;
    let active = true;
    function measure() {
      if (!active || !nav || !copy) return;
      const available = nav.getBoundingClientRect().width;
      // No width: the navigation is hidden (the collapsed menu is showing). Measured when it gets one.
      if (available === 0) return;
      const widths = [...copy.children].map((child) => child.getBoundingClientRect().width);
      const more = widths.pop() ?? 0;
      setFitting(fitNavItems(widths, more, available, NAV_GAP));
    }
    measure();
    // The nav's width follows the window and the controls on the right; the copy's follows the font, so a
    // font that finishes loading or a theme with another font measures again too.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    observer.observe(copy);
    document.fonts?.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [canMeasure, itemKeys, currentKey]);

  const measured = fitting !== null;
  const shown = measured ? items.slice(0, fitting) : items;
  const rest = measured ? items.slice(fitting) : [];
  const restHasCurrent = rest.some((item) => item.key === currentKey);

  return (
    <nav ref={navRef} aria-label="Main" className="relative hidden min-w-0 flex-1 min-[1401px]:block">
      <div className={`-m-1 flex h-[42px] items-center gap-x-0.5 p-1 ${measured ? "" : "flex-wrap content-start gap-y-4 overflow-hidden focus-within:overflow-visible"}`}>
        {shown.map((item) =>
          item.href ? (
            <Link key={item.key} href={item.href} title={item.title} aria-current={item.key === currentKey ? "page" : undefined} className={NAV_ITEM}>
              <ItemLabel item={item} />
            </Link>
          ) : (
            <AdminMenu key={item.key} item={item} current={item.key === currentKey} pathname={pathname} />
          ),
        )}
        {rest.length > 0 && (
          <PopoverMenu
            id="more-menu"
            current={restHasCurrent}
            buttonClassName={`${NAV_ITEM} cursor-pointer`}
            panelClassName={`${PANEL} right-0 max-h-[calc(100vh-80px)] w-64 overflow-y-auto`}
            label={
              <>
                <MoreLabel />
                {restHasCurrent && <span className="sr-only">, holds the current page</span>}
              </>
            }
          >
            {rest.map(
              (item) => item.href && <MenuLink key={item.key} href={item.href} label={item.title ?? item.label} current={item.key === currentKey} />,
            )}
            {rest.some((item) => item.key === "admin") && <AdminGroup pathname={pathname} />}
          </PopoverMenu>
        )}
      </div>
      {canMeasure && (
        <div aria-hidden inert className="pointer-events-none invisible absolute inset-0 overflow-hidden">
          {/* Every item, then "More" in its widest (current) style. */}
          <div ref={copyRef} data-nav-measure className="flex w-max">
            {items.map((item) => (
              <span key={item.key} aria-current={item.key === currentKey ? "page" : undefined} className={NAV_ITEM}>
                <ItemLabel item={item} />
              </span>
            ))}
            <span aria-current="page" className={NAV_ITEM}>
              <MoreLabel />
            </span>
          </div>
        </div>
      )}
    </nav>
  );
}

/**
 * The navigation in named groups, while the new Home is on (#721): a menu per group, a link for the rest and the
 * Admin menu as usual. The group that holds the current page is marked. When the row is too narrow it wraps.
 */
function GroupedNav({ sections, currentKey, pathname }: { sections: NavSection[]; currentKey: string | null; pathname: string }) {
  return (
    <nav aria-label="Main" className="hidden min-w-0 flex-wrap items-center gap-0.5 min-[1241px]:flex">
      {sections.map(({ label, items }) => {
        if (!label) {
          return items.map((item) =>
            item.href ? (
              <Link key={item.key} href={item.href} aria-current={item.key === currentKey ? "page" : undefined} className={NAV_ITEM}>
                {item.label}
              </Link>
            ) : (
              <AdminMenu key={item.key} item={item} current={item.key === currentKey} pathname={pathname} />
            ),
          );
        }
        const holdsCurrent = items.some((item) => item.key === currentKey);
        return (
          <PopoverMenu
            key={label}
            id={`group-menu-${label}`}
            current={holdsCurrent}
            buttonClassName={`${NAV_ITEM} cursor-pointer`}
            panelClassName={`${PANEL} left-0 w-72`}
            label={
              <>
                {label}
                <Chevron />
                {holdsCurrent && <span className="sr-only">, holds the current page</span>}
              </>
            }
          >
            <nav aria-label={label} className="grid gap-0.5">
              {items.map(
                (item) =>
                  item.href && <MenuLink key={item.key} href={item.href} icon={item.icon} label={item.title ?? item.label} current={item.key === currentKey} />,
              )}
            </nav>
          </PopoverMenu>
        );
      })}
    </nav>
  );
}

/**
 * The app header (#65, #256): the wordmark on the left, the main navigation with the current part of the app
 * marked, "Jump to" (Ctrl+K) and the acting user. Items a role can't open are left out. Up to 1400px wide the
 * navigation collapses into a menu button showing the current page; wider, items that don't fit go under "More". The header owns the one Ctrl+K palette:
 * a page's own items (registered through `PaletteProvider`) come first, then the "Go to" pages.
 * `grouped` (the new Home is on, #721) puts the same items in named groups instead, inline from 1241px.
 * On the sign-in page (`/`) only the wordmark shows, so the tile picker is the single way to choose a user there.
 */
export function AppHeader({ devStub, user, grouped = false }: { devStub: boolean; user: PublicUser | null; grouped?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const isSignIn = pathname === "/";
  const role = user?.role ?? null;
  const items = navItemsFor(role);
  const currentKey = currentNavKey(pathname, role);
  const currentItem = items.find((item) => item.key === currentKey);

  const registrationRef = usePageRegistration();
  const { open: paletteOpen, openPalette, closePalette, dismissPalette } = usePaletteToggle();
  const [page, setPage] = useState<PageRegistration | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const savedPalette = getPalette(useSavedPalette());

  // The header outlives navigation, so a palette (and the page items it took when it opened) must not outlive
  // the page or the acting user that registered them: adjust the state while rendering when either changes.
  const scope = `${pathname}
${user?.id ?? ""}`;
  const [seenScope, setSeenScope] = useState(scope);
  if (seenScope !== scope) {
    setSeenScope(scope);
    setPage(null);
    if (paletteOpen) dismissPalette();
  }

  function openJump() {
    setPage(registrationRef?.current ?? null);
    openPalette();
  }

  useEffect(() => {
    if (isSignIn) return;
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) closePalette();
        else openJump();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  const themeItems = PALETTES.map((palette): PaletteItem => ({
    group: THEME_GROUP,
    icon: "layers",
    label: `Theme: ${palette.name}`,
    meta: palette.id === savedPalette.id ? "Current" : palette.sans,
    href: `#${palette.id}`,
  }));
  const paletteItems: PaletteItem[] = [...(page?.items ?? []), ...goToPaletteItems(role, pathname), ...themeItems];
  function selectItem(item: PaletteItem) {
    // A theme command applies the theme in place; its `href` only identifies it.
    if (item.group === THEME_GROUP) return savePalette(item.href.slice(1));
    // The handler of the page the items came from, not whatever page is registered now.
    if (item.group !== GO_TO_GROUP && page?.onSelect) page.onSelect(item);
    else router.push(item.href);
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 border-b border-rg-line bg-rg-surface px-4 py-2.5 sm:px-5 sm:py-3">
      {/* From 1401px this takes what the controls leave; its minimum (logo and "More") is what wraps them. */}
      <div
        className={
          grouped
            ? "flex min-w-0 items-center gap-3 min-[1241px]:gap-5"
            : "flex min-w-0 items-center gap-3 min-[1401px]:min-w-[270px] min-[1401px]:flex-1 min-[1401px]:gap-5"
        }
      >
        <Link
          href={isSignIn ? "/" : "/home"}
          className={`flex shrink-0 items-center gap-3 rounded-[10px] text-rg-ink no-underline ${FOCUS}`}
          aria-label="ISMS - system onboarding"
        >
          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-[var(--rg-radius-md)] bg-rg-accent">
            <span className="size-3 rounded-full border-2 border-rg-on-accent" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-bold">ISMS</span>
            <span className="hidden text-xs text-rg-muted sm:block">System onboarding</span>
          </span>
        </Link>

        {!isSignIn && items.length > 0 && (
          <>
            {grouped ? (
              <GroupedNav sections={navSectionsFor(role)} currentKey={currentKey} pathname={pathname} />
            ) : (
              <MainNav items={items} currentKey={currentKey} pathname={pathname} />
            )}

            <div className={grouped ? "min-w-0 min-[1241px]:hidden" : "min-w-0 min-[1401px]:hidden"}>
              <PopoverMenu
                id="go-to-menu"
                buttonClassName={`${BUTTON} max-w-full`}
                panelClassName={`${PANEL} left-0 w-[min(300px,calc(100vw-32px))]${grouped ? " max-h-[calc(100vh-80px)] overflow-y-auto" : ""}`}
                label={
                  <>
                    <Icon name={currentItem?.icon ?? "grid"} size={16} />
                    <span className="truncate">{currentItem?.label ?? "Menu"}</span>
                    <Chevron />
                  </>
                }
              >
                <nav aria-label="Go to" className="grid gap-0.5">
                  {grouped
                    ? navSectionsFor(role).map(({ label, items: inSection }) => {
                        const links = inSection.map(
                          (item) =>
                            item.href && <MenuLink key={item.key} href={item.href} label={item.title ?? item.label} current={item.key === currentKey} />,
                        );
                        return label ? (
                          <div key={label} role="group" aria-label={label} className="grid gap-0.5">
                            <span aria-hidden className={`px-2.5 pt-2 pb-0.5 ${PLAIN_MENU_LABEL}`}>
                              {label}
                            </span>
                            {links}
                          </div>
                        ) : (
                          links
                        );
                      })
                    : items.map(
                        (item) =>
                          item.href && <MenuLink key={item.key} href={item.href} label={item.title ?? item.label} current={item.key === currentKey} />,
                      )}
                </nav>
                <div className="mt-1 grid gap-1.5 border-t border-rg-line px-2.5 pt-2 sm:hidden">
                  <span className={grouped ? PLAIN_MENU_LABEL : MENU_LABEL}>Mode</span>
                  <ModeSwitch className="flex w-full [&>button]:flex-1" />
                  <span className={`mt-1 ${grouped ? PLAIN_MENU_LABEL : MENU_LABEL}`}>Theme</span>
                  <button type="button" onClick={() => setThemeOpen(true)} aria-haspopup="dialog" className={`${BUTTON} w-full justify-between`}>
                    {savedPalette.name}
                    <Chevron />
                  </button>
                </div>
                {items.some((item) => item.key === "admin") && <AdminGroup pathname={pathname} plain={grouped} />}
              </PopoverMenu>
            </div>
          </>
        )}
      </div>

      {!isSignIn && (
        <div className={grouped ? "ml-auto flex min-w-0 items-center gap-2.5" : "flex min-w-0 items-center gap-2.5 min-[1401px]:ml-auto"}>
          {user && (
            <button type="button" onClick={openJump} aria-keyshortcuts="Control+K" aria-label="Jump to" className={BUTTON}>
              <Icon name="search" size={16} />
              <span className="hidden sm:inline">Jump to</span>
              <kbd className="hc-kbd hidden sm:inline" aria-hidden="true">
                Ctrl K
              </kbd>
            </button>
          )}
          <ThemeMenu open={themeOpen} onOpenChange={setThemeOpen} />
          {/* Grouped, the Theme menu (and the compact menu on phones) holds Mode. */}
          {!grouped && <ModeSwitch className="hidden sm:inline-flex" />}
          {devStub ? (
            <RoleSwitcher />
          ) : (
            user && (
              <>
                <UserChip user={user} />
                {/* Entra sign-in (#494): a POST form, so signing out can't be triggered by a link or a prefetch. */}
                <form method="post" action="/api/auth/sign-out">
                  <button type="submit" className={BUTTON}>
                    Sign out
                  </button>
                </form>
              </>
            )
          )}
        </div>
      )}

      {!isSignIn && paletteOpen && (
        <JumpPalette items={paletteItems} onClose={closePalette} onSelect={selectItem} placeholder={page?.placeholder ?? "Jump to a page…"} />
      )}
    </header>
  );
}

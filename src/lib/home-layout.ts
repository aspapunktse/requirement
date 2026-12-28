/**
 * Which Home a browser shows (#721). A per-browser cookie that only picks a layout: it is never read for
 * authorization, and a missing or unknown value means today's Home. Safe to import from client components.
 */
export const HOME_LAYOUT_COOKIE = "home-layout";
export const NEW_HOME_VALUE = "new";

export const isNewHome = (value: string | undefined | null): boolean => value === NEW_HOME_VALUE;

/** Writes (or, for today's Home, removes) the cookie. Browser only; follow with `router.refresh()`. */
export function rememberHomeLayout(newHome: boolean): void {
  const [value, maxAge] = newHome ? [NEW_HOME_VALUE, 60 * 60 * 24 * 365] : ["", 0];
  document.cookie = `${HOME_LAYOUT_COOKIE}=${value}; path=/; max-age=${maxAge}; samesite=lax`;
}

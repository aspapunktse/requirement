/** The hash that opens a Control's drawer on the Controls tab: `#controls/A.5.13`. */
export function controlHash(code: string): string {
  return `#controls/${encodeURIComponent(code)}`;
}

/**
 * The link to one Assessment Query (#695): the Controls tab with the Control's drawer open, and `?query=` naming
 * which of the Control's Queries to bring into view. Every task that stands for a Query links here.
 */
export function queryHref(systemId: string, controlCode: string, queryId: string): string {
  return `/systems/${systemId}?query=${encodeURIComponent(queryId)}${controlHash(controlCode)}`;
}

/** The Assessment Query a URL's query string names (`?query=<id>`), or null. */
export function queryIdFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("query") || null;
}

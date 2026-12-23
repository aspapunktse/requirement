/**
 * The pure form of `scopedSystemsWhere` (`business-risk-owner.ts`), for a screen that shows which Systems a portfolio covers
 * and why, and follows a tick at once. A loader test holds the two together. No server imports.
 */

export type PortfolioSystem = {
  id: string;
  name: string;
  /** The Business Units the System declares. */
  unitIds: string[];
  /** The Frameworks in its effective Framework Scope, without the always-in-scope base. */
  frameworkIds: string[];
};

export type Portfolio = {
  /** Every Business Unit held, directly or through a Business Area. */
  unitIds: ReadonlySet<string>;
  frameworkIds: ReadonlySet<string>;
  /** The base Framework's id when it is held: it is in every System's scope. */
  baseFrameworkId: string | null;
};

/** Through which held Business Units and Frameworks the portfolio covers `system`; null when it doesn't. */
export function portfolioVia(system: PortfolioSystem, portfolio: Portfolio): { unitIds: string[]; frameworkIds: string[] } | null {
  const unitIds = system.unitIds.filter((id) => portfolio.unitIds.has(id));
  const frameworkIds = system.frameworkIds.filter((id) => id !== portfolio.baseFrameworkId && portfolio.frameworkIds.has(id));
  if (portfolio.baseFrameworkId) frameworkIds.unshift(portfolio.baseFrameworkId);
  return unitIds.length === 0 && frameworkIds.length === 0 ? null : { unitIds, frameworkIds };
}

/**
 * The pure part of Risk appetite (#635, #636): the breach type and its text, safe to import from a client component. It must reach no
 * Prisma or App Setting code (`risk-appetite.ts` has those); a test walks its imports to keep it so.
 */
export type AppetiteBreach = { score: number; threshold: number };

/** The text a breach reads as wherever a Risk is listed. */
export const breachText = (breach: AppetiteBreach) => `above risk appetite (residual ${breach.score}, appetite ${breach.threshold})`;

/** The one rule: strictly above the threshold. A score equal to it is within appetite. */
export const isAboveAppetite = (score: number | null, threshold: number): boolean => score !== null && score > threshold;

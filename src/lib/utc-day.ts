/** The UTC calendar day of an instant, as the midnight-UTC Date stored in `StatSnapshot.day`. */
export function utcDay(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

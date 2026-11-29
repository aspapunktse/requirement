/**
 * Deactivated Users (#365). A deactivated User can't act and is hidden from every User picker, but the row, the role and the
 * history stay. No server imports, so a client component can use the label helper too.
 */

/** A Prisma `where` fragment for Users who can still act: spread it into any picker or "assigned user" check. */
export const ACTIVE_USER = { deactivatedAt: null } as const;

/** The marker shown after a deactivated User's name wherever it appears in history or as the holder of something. */
export const DEACTIVATED_MARK = "(deactivated)";

/** A User's name for display: marked when they are deactivated. */
export function userLabel(user: { name: string; deactivatedAt?: Date | string | null }): string {
  return user.deactivatedAt ? `${user.name} ${DEACTIVATED_MARK}` : user.name;
}

/** The refusal for assigning a deactivated User to anything. */
export const DEACTIVATED_ASSIGNEE_ERROR = "That User is deactivated";

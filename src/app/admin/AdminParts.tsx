import "@/app/home/home.css";
import "@/app/systems/systems.css";
import "./admin.css";

/** Small parts shared by the Admin registers (#506). No state of their own, so server and client can both render them. */

/** A stat card that filters the register below it. */
export function StatFilter({ label, value, pressed, warn = false, onClick }: { label: string; value: number; pressed: boolean; warn?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`hc-card hc-stat${warn ? " warn" : ""}`} aria-pressed={pressed} onClick={onClick}>
      <span className="k">
        {label}
        <em aria-hidden="true">Filter →</em>
      </span>
      <span className="v">{value}</span>
    </button>
  );
}

/** Shown while an Admin register's server loader runs. */
export function AdminLoading({ label }: { label: string }) {
  return (
    <div className="hc adm" role="status" aria-label={`Loading ${label}`}>
      <div className="adm-skeleton" style={{ minHeight: 140 }} />
      <div className="adm-skeleton" style={{ minHeight: 360 }} />
    </div>
  );
}

/** Two letters for an avatar. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

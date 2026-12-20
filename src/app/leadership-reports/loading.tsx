import "@/app/home/home.css";
import "./leadership-reports.css";

/** Shown while a Leadership Reports page loads (#644). */
export default function Loading() {
  return (
    <div className="hc lr" role="status" aria-label="Loading Leadership Reports">
      <div className="lr-skeleton" style={{ minHeight: 120 }} />
      <div className="lr-skeleton" style={{ minHeight: 320 }} />
    </div>
  );
}

import "@/app/home/home.css";
import "./audit-planning.css";

/** Shown while the Audit Plan page loads (#640). */
export default function Loading() {
  return (
    <div className="hc ap" role="status" aria-label="Loading the Audit Plan">
      <div className="ap-skeleton" style={{ minHeight: 140 }} />
      <div className="ap-skeleton" style={{ minHeight: 360 }} />
    </div>
  );
}

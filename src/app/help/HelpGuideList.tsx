import Link from "next/link";
import { Icon } from "@/components/HomeGraphics";
import type { HelpLink } from "./help-content";

export function HelpGuideList({ title, guides }: { title: string; guides: HelpLink[] }) {
  return (
    <section className="hc-card">
      <header className="hc-card-h"><h2>{title}</h2></header>
      <ul className="help-guide-list">
        {guides.map(({ href, title: label }) => (
          <li key={href}><Link href={href} prefetch={false}>{label}<Icon name="arrow" size={16} /></Link></li>
        ))}
      </ul>
    </section>
  );
}

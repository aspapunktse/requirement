import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Markdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { getActingUser } from "@/lib/acting-user";
import { HelpDiagram } from "../HelpDiagram";
import { HelpGuideList } from "../HelpGuideList";
import { HelpPicker } from "../HelpPicker";
import { HelpSidebar } from "../HelpSidebar";
import { helpMarkdownHref, loadHelpCatalog, loadHelpGuide, resolveHelpPath } from "../help-content";
import { diagramFromImage } from "../help-diagrams";

export const metadata: Metadata = { title: "Help · ISMS" };

export default async function HelpReaderPage({ params }: PageProps<"/help/[...path]">) {
  if (!(await getActingUser())) redirect("/");

  const location = resolveHelpPath((await params).path);
  if (!location) notFound();

  const { section, slug } = location;
  const catalog = await loadHelpCatalog();
  const index = catalog.find((entry) => entry.section === section)!;
  const guide = slug === null ? null : await loadHelpGuide(section, slug);
  const currentHref = guide?.href ?? index.href;

  return (
    <main className="hc help-page help-reader">
      <HelpSidebar currentHref={currentHref}>
        <Link href="/help" className="help-sidebar-home">Help</Link>
        {catalog.map(({ href, title, groups }) => (
          <div key={href} className="help-sidebar-section">
            <Link className="help-sidebar-index" href={href} aria-current={href === currentHref ? "page" : undefined}>{title}</Link>
            {groups.map(({ label, guides }) => (
              <div key={label}>
                {groups.length > 1 && <p>{label}</p>}
                <ul>
                  {guides.map(({ href: guideHref, title: guideTitle }) => (
                    <li key={guideHref}>
                      <Link href={guideHref} prefetch={false} aria-current={guideHref === currentHref ? "page" : undefined}>{guideTitle}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </HelpSidebar>
      <HelpPicker key={currentHref} catalog={catalog} currentHref={currentHref} />
      {guide ? (
        <article className="hc-card help-article">
          <header><h1>{guide.title}</h1></header>
          <div className="help-markdown">
            <Markdown
              remarkPlugins={[remarkGfm]}
              skipHtml
              urlTransform={(url, key) => defaultUrlTransform(key === "href" ? helpMarkdownHref(url, section) : url)}
              components={{
                a: ({ href, children }) => href?.startsWith("/") && !href.startsWith("//")
                  ? <Link href={href}>{children}</Link>
                  : <a href={href || undefined}>{children}</a>,
                p: ({ node, children, ...attributes }) => {
                  const image = node?.children.length === 1 ? node.children[0] : undefined;
                  const diagram = image?.type === "element" && image.tagName === "img"
                    ? diagramFromImage(image.properties.src)
                    : null;
                  return diagram
                    ? <figure className="help-diagram">
                        {children}
                        <HelpDiagram id={diagram.id} title={diagram.title} />
                      </figure>
                    : <p {...attributes}>{children}</p>;
                },
                table: ({ children }) => <div className="help-table" tabIndex={0} role="region" aria-label="Guide table"><table>{children}</table></div>,
              }}
            >
              {guide.markdown}
            </Markdown>
          </div>
        </article>
      ) : (
        <div className="help-index">
          <h1>{index.title}</h1>
          {index.groups.map(({ label, guides }) => <HelpGuideList key={label} title={label} guides={guides} />)}
        </div>
      )}
    </main>
  );
}

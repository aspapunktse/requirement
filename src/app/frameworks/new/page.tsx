import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { canSeeDraftFrameworks } from "@/lib/frameworks";
import "@/app/home/home.css";
import "../frameworks.css";
import { NewFrameworkForm } from "./NewFrameworkForm";
import { accessState } from "@/components/access/access-state";

/**
 * "New Framework" (issue #266, product-owner decision 4b): the create form that used to sit at the foot of
 * the old Framework admin page, on its own page in the Home look. Compliance Managers and Admins only (the same roles
 * `POST /api/frameworks` admits). The new Framework starts as a Draft; its editor, `/frameworks/[id]/edit`, opens next.
 */
export default async function NewFrameworkPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "framework-new", state: "no-user" });
  }

  if (!canSeeDraftFrameworks(user)) {
    return accessState({ page: "framework-new", state: "role", user, path: "/frameworks/new", back: { href: "/frameworks", label: "Back to Frameworks" } });
  }

  const frameworks = await prisma.framework.findMany({
    select: { id: true, name: true, version: true },
    orderBy: [{ name: "asc" }, { version: "asc" }],
  });

  return <NewFrameworkForm frameworks={frameworks} />;
}

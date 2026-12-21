import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadUseCaseRegister } from "@/lib/ai-use-cases";
import { NO_AI_GROUP_TEXT } from "@/lib/ai-use-case-rules";
import { buttonClassName } from "@/components/ui/Button";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { UseCaseList } from "@/app/systems/ai-use-cases/UseCaseList";

/**
 * A System's AI use cases (#654): the use cases on it that the acting User can read, and a link to add one. They never affect the
 * System's ATO. A System that doesn't exist or can't be seen reads the same.
 */
export default async function SystemAiUseCasesPage({ params }: PageProps<"/systems/[id]/ai-use-cases">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const system = await prisma.system.findFirst({ where: { AND: [{ id }, await visibleSystemsWhere(user)] }, select: { id: true, name: true } });
  if (!system) {
    return (
      <div className="mx-auto max-w-4xl p-6" role="status">
        <h1 className="text-xl font-semibold">System not found</h1>
        <p>
          It doesn&apos;t exist, or you can&apos;t see it. <Link href="/systems">Back to the Systems list</Link>
        </p>
      </div>
    );
  }
  const register = await loadUseCaseRegister(user, system.id);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <p className="mb-2 text-sm">
        <Link href={`/systems/${system.id}`}>{system.name}</Link>
      </p>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl">AI use cases on {system.name}</h1>
        <Link className={buttonClassName("primary")} href={`/systems/ai-use-cases/new?system=${encodeURIComponent(system.id)}`}>
          Add an AI use case
        </Link>
      </div>
      {!register.groupSet && (
        <p className="mb-4 text-sm text-rg-muted" role="status">
          {NO_AI_GROUP_TEXT}
        </p>
      )}
      <UseCaseList items={register.items} showSystem={false} />
      <p className="mt-4 text-sm text-rg-muted">AI use cases never change this System&apos;s ATO.</p>
    </div>
  );
}

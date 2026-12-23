import type { OnboardingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canCreateOnSystem, loadAiAccess, readAiUseCase, readUseCaseRegister, type UseCaseRegister, type UseCaseView } from "@/lib/ai-use-cases";
import { ownFirst } from "@/lib/ai-use-case-register-rules";

/**
 * What the AI use case register and a use case's detail read (#656, slice 3 of #559; design proposals A and C), each in one
 * snapshot. Every use case comes through the existing read rule (`readUseCaseRegister`, `readAiUseCase`) and every System through
 * the System visibility rule, so a count never includes what the viewer can't see. Nothing here writes.
 */

type Actor = Parameters<typeof readUseCaseRegister>[1];

export type AiSystemRow = {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  status: OnboardingStatus;
  /** The viewer may register a use case on it (the rule `createAiUseCase` checks). */
  canRegister: boolean;
};

export type AiRegisterData = UseCaseRegister & {
  /** Every System the viewer can see, their own first. */
  systems: AiSystemRow[];
};

export async function loadAiRegister(user: Actor): Promise<AiRegisterData> {
  return prisma.$transaction(async (tx) => {
    const register = await readUseCaseRegister(tx, user);
    const access = await loadAiAccess(tx, user);
    const systems = await tx.system.findMany({
      where: await visibleSystemsWhere(user, tx),
      select: { id: true, name: true, ownerId: true, status: true, owner: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return {
      ...register,
      systems: ownFirst(systems, user.id).map((system) => ({
        id: system.id,
        name: system.name,
        ownerId: system.ownerId,
        ownerName: system.owner.name,
        status: system.status,
        canRegister: canCreateOnSystem(access, user, system.ownerId),
      })),
    };
  }, READ_SNAPSHOT);
}

export type UseCaseDetailData = {
  useCase: UseCaseView;
  currentUserId: string;
  /** The System's Onboarding Status (its ATO), shown and never changed here. */
  systemStatus: OnboardingStatus;
  /** How many use cases the System has; whoever sees the System reads them all. */
  systemUseCaseCount: number;
  /** What the change form offers; null for a reader who may not edit. */
  choices: { systems: { id: string; name: string; informationTypes: { id: string; name: string }[] }[]; users: { id: string; name: string }[] } | null;
};

/** One use case with what its detail shows, or null when it doesn't exist or its System can't be seen. */
export async function loadUseCaseDetail(user: Actor, id: string): Promise<UseCaseDetailData | null> {
  return prisma.$transaction(async (tx) => {
    const useCase = await readAiUseCase(tx, user, id);
    if (!useCase) return null;
    const system = await tx.system.findUniqueOrThrow({
      where: { id: useCase.system.id },
      select: { status: true, informationTypes: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
    });
    const systemUseCaseCount = await tx.aiUseCase.count({ where: { systemId: useCase.system.id } });
    let choices: UseCaseDetailData["choices"] = null;
    if (useCase.canEdit) {
      const users = await tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } });
      // A deactivated owner stays selectable, so saving other changes doesn't hand the use case over.
      if (!users.some((entry) => entry.id === useCase.owner.id)) users.push({ id: useCase.owner.id, name: `${useCase.owner.name} (deactivated)` });
      choices = { systems: [{ ...useCase.system, informationTypes: system.informationTypes }], users };
    }
    return { useCase, currentUserId: user.id, systemStatus: system.status, systemUseCaseCount, choices };
  }, READ_SNAPSHOT);
}

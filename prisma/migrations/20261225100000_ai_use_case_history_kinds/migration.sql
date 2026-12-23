-- AlterEnum: history kinds for review decisions and reassessment (#655). Their own migration, so later ones can use them.
ALTER TYPE "AiUseCaseHistoryKind" ADD VALUE 'DECIDED';
ALTER TYPE "AiUseCaseHistoryKind" ADD VALUE 'REOPENED';

import { notFound, redirect } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readPolicyView } from "@/lib/organization-policies";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { accessState } from "@/components/access/access-state";

/**
 * One Organization Policy by its own address (#610; links from My tasks, the Control page and older bookmarks). Since #613 the policy
 * is the panel of the register, so a reader who may see it is sent there with it selected. A policy the acting User may not read is a
 * 404, as if it did not exist.
 */
export default async function PolicyPage({ params }: PageProps<"/organization/policies/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "policies", state: "no-user" });
  const policy = await prisma.$transaction((tx) => readPolicyView(tx, user, id, new Date()), READ_SNAPSHOT);
  if (!policy) notFound();
  redirect(`/organization/policies?selected=${encodeURIComponent(policy.id)}`);
}

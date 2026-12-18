import type { PolicyControlView } from "@/lib/organization-policies";

/** What a policy form offers: the active Users to own a policy and the Organizational Controls to link. */
export type PolicyChoices = { users: { id: string; name: string }[]; controls: PolicyControlView[] };

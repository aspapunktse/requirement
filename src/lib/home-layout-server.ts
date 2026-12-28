import { cookies } from "next/headers";
import { HOME_LAYOUT_COOKIE, isNewHome } from "@/lib/home-layout";

/** Whether this browser chose the new Home (#721), read on the server so the right page renders first. */
export async function newHomeChosen(): Promise<boolean> {
  return isNewHome((await cookies()).get(HOME_LAYOUT_COOKIE)?.value);
}

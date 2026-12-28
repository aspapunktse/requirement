"use client";

import { useRouter } from "next/navigation";
import { rememberHomeLayout } from "@/lib/home-layout";

/** The quiet button that moves this browser between today's Home and the new one (#721). */
export function HomeLayoutSwitch({ toNew, className }: { toNew: boolean; className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={`min-h-11 cursor-pointer rounded-[10px] px-2 text-[13.5px] font-semibold text-rg-muted underline underline-offset-4 hover:text-rg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rg-accent sm:min-h-8 ${className ?? ""}`}
      onClick={() => {
        rememberHomeLayout(toNew);
        router.refresh();
      }}
    >
      {toNew ? "Try the new Home" : "Back to the current Home"}
    </button>
  );
}

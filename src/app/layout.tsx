import type { Metadata } from "next";
import { AiAssistant } from "@/components/AiAssistant";
import { AppHeader } from "@/components/AppHeader";
import { PaletteProvider } from "@/components/PaletteProvider";
import { getActingUser, isDevAuthStubEnabled } from "@/lib/acting-user";
import { newHomeChosen } from "@/lib/home-layout-server";
import { FONT_VARIABLE_CLASSES } from "@/app/theme-fonts";
import { MODE_INIT_SCRIPT } from "@/lib/mode";
import { PALETTE_INIT_SCRIPT } from "@/lib/palette";
import { sensitivityTokenCss } from "@/lib/sensitivity-level-css";
import { listSensitivityLevels } from "@/lib/sensitivity-level-data";
import "./globals.css";

export const metadata: Metadata = {
  title: "ISMS - system onboarding",
  description: "Onboard systems against the ISMS Control Library, assess controls and track risks.",
};

/** The Sensitivity Level colour tokens (#291), read on each request so a save shows on the next page load. Falls back to the defaults if the read fails. */
async function readSensitivityTokenCss(): Promise<string> {
  try {
    return sensitivityTokenCss(await listSensitivityLevels());
  } catch {
    return sensitivityTokenCss([]);
  }
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getActingUser();
  const sensitivityCss = await readSensitivityTokenCss();
  // A browser that chose the new Home gets the grouped navigation on every page (#721).
  const grouped = await newHomeChosen();

  return (
    <html lang="en" className={`h-full antialiased ${FONT_VARIABLE_CLASSES}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MODE_INIT_SCRIPT + PALETTE_INIT_SCRIPT }} />
        <style id="sensitivity-level-tokens" dangerouslySetInnerHTML={{ __html: sensitivityCss }} />
      </head>
      <body className="min-h-full flex flex-col">
        <PaletteProvider>
          <AppHeader devStub={isDevAuthStubEnabled()} user={user} grouped={grouped} />
          {user && <AiAssistant key={user.id} />}
          {children}
        </PaletteProvider>
      </body>
    </html>
  );
}

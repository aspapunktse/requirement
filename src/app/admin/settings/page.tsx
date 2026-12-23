import { getActingUser } from "@/lib/acting-user";
import { APP_SETTINGS, SETTING_SECTIONS } from "@/lib/app-settings";
import { loadSettingsPage } from "./settings-data";
import { SettingsRegister } from "./SettingsRegister";

/** Settings (#240): the Admin-editable App Settings, rendered from the registry in `src/lib/app-settings.ts`. */
export default async function SettingsPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (user.role !== "ADMIN") {
    return <p className="p-6 text-rg-muted">Only Admins can change settings.</p>;
  }

  return <SettingsRegister key={user.id} sections={SETTING_SECTIONS} definitions={APP_SETTINGS} {...await loadSettingsPage({ id: user.id, role: "ADMIN" })} />;
}

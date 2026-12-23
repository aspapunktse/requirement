import { getActingUser } from "@/lib/acting-user";
import { APP_SETTINGS, SETTING_SECTIONS } from "@/lib/app-settings";
import { loadSettingsPage } from "./settings-data";
import { SettingsRegister } from "./SettingsRegister";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

/** Settings (#240): the Admin-editable App Settings, rendered from the registry in `src/lib/app-settings.ts`. */
export default async function SettingsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "settings", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "settings", state: "role", user, path: "/admin/settings" });
  }

  return <SettingsRegister key={user.id} sections={SETTING_SECTIONS} definitions={APP_SETTINGS} {...await loadSettingsPage({ id: user.id, role: "ADMIN" })} />;
}

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "../page";
import { CaseDesk } from "../CaseDesk";
import { HomeCommandCenter } from "../HomeCommandCenter";
import { HomeLayoutSwitch } from "../HomeLayoutSwitch";

const refresh = vi.fn();
let chosen = false;
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), usePathname: () => "/home" }));
vi.mock("@/lib/home-layout-server", () => ({ newHomeChosen: async () => chosen }));
vi.mock("@/lib/acting-user", () => ({ getActingUser: async () => ({ id: "u1", name: "Ada", role: "SYSTEM_OWNER" }) }));
vi.mock("../home-view", () => ({ homeView: async () => ({ from: "today" }) }));
vi.mock("../case-desk-view", () => ({ caseDeskView: async () => ({ from: "new" }) }));

type Element = { type: unknown; props: { children?: Element[]; view?: { from: string }; toNew?: boolean } };

afterEach(() => {
  cleanup();
  chosen = false;
  refresh.mockClear();
  document.cookie = "home-layout=; path=/; max-age=0";
});

describe("/home (#721)", () => {
  it("shows today's Home, with the way to the new one, by default", async () => {
    const page = (await HomePage()) as unknown as Element;
    const [bar, home] = page.props.children!;
    expect(bar.props.children).toMatchObject({ type: HomeLayoutSwitch, props: { toNew: true } });
    expect(home).toMatchObject({ type: HomeCommandCenter, props: { view: { from: "today" } } });
  });

  it("shows the new Home once chosen", async () => {
    chosen = true;
    expect(await HomePage()).toMatchObject({ type: CaseDesk, props: { view: { from: "new" } } });
  });

  it("switches both ways and reloads the page", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<HomeLayoutSwitch toNew />);
    await user.click(screen.getByRole("button", { name: "Try the new Home" }));
    expect(document.cookie).toContain("home-layout=new");

    rerender(<HomeLayoutSwitch toNew={false} />);
    screen.getByRole("button", { name: "Back to the current Home" }).focus();
    await user.keyboard("{Enter}");
    expect(document.cookie).not.toContain("home-layout");
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

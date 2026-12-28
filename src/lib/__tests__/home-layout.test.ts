import { afterEach, describe, expect, it, vi } from "vitest";
import { HOME_LAYOUT_COOKIE, isNewHome, rememberHomeLayout } from "@/lib/home-layout";
import { newHomeChosen } from "@/lib/home-layout-server";

let stored: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === HOME_LAYOUT_COOKIE && stored !== undefined ? { name, value: stored } : undefined) }),
}));

const read = () => document.cookie.split("; ").find((part) => part.startsWith(`${HOME_LAYOUT_COOKIE}=`));

afterEach(() => {
  stored = undefined;
  rememberHomeLayout(false);
});

describe("the Home layout cookie (#721)", () => {
  it.each([undefined, "", "old", "NEW", "new ", "true"])("keeps today's Home for %j", async (value) => {
    stored = value;
    expect(isNewHome(value)).toBe(false);
    expect(await newHomeChosen()).toBe(false);
  });

  it("chooses the new Home for the one known value", async () => {
    stored = "new";
    expect(await newHomeChosen()).toBe(true);
  });

  it("is written and removed by the switch", () => {
    rememberHomeLayout(true);
    expect(read()).toBe("home-layout=new");
    rememberHomeLayout(false);
    expect(read()).toBeUndefined();
  });
});

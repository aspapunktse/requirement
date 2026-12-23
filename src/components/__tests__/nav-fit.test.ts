import { describe, expect, it } from "vitest";
import { fitNavItems } from "../nav-fit";

describe("fitNavItems (#697)", () => {
  const widths = [100, 100, 100];

  it("keeps every item when they fit, without room for More", () => {
    expect(fitNavItems(widths, 80, 1000, 2)).toBe(3);
    expect(fitNavItems(widths, 80, 304, 2)).toBe(3);
  });

  it("counts the width of More once something doesn't fit", () => {
    // Two items would fit in 303 on their own (202), and with More (80 + 2 * 102 = 284).
    expect(fitNavItems(widths, 80, 303, 2)).toBe(2);
    // Two items (202) still fit in 250, but not beside More.
    expect(fitNavItems(widths, 80, 250, 2)).toBe(1);
  });

  it("fits an item exactly at the boundary, and not one pixel short", () => {
    expect(fitNavItems(widths, 80, 284, 2)).toBe(2);
    expect(fitNavItems(widths, 80, 283, 2)).toBe(1);
  });

  it("fits none when not even one item fits beside More", () => {
    expect(fitNavItems(widths, 80, 181, 2)).toBe(0);
    expect(fitNavItems(widths, 80, 0, 2)).toBe(0);
  });

  it("stops at the first item that doesn't fit, so the order is kept", () => {
    expect(fitNavItems([100, 300, 10], 80, 250, 2)).toBe(1);
  });

  it("has nothing to do with no items", () => {
    expect(fitNavItems([], 80, 0, 2)).toBe(0);
  });
});

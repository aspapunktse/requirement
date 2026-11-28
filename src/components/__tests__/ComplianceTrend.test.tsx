import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ComplianceTrend } from "../ComplianceTrend";

const point = (day: string, percentage: number | null) => ({ day, percentage, met: 1, applicable: 2 });

describe("ComplianceTrend (#466)", () => {
  it("draws a trend from two or more recorded days", () => {
    render(<ComplianceTrend label="ISO Compliance Percentage" points={[point("2026-11-26", 40), point("2026-11-27", 50), point("2026-11-28", 62.5)]} />);
    expect(screen.getByTestId("compliance-trend")).toHaveAttribute("aria-label", "ISO Compliance Percentage: 40% on 2026-11-26, 62.5% on 2026-11-28");
    expect(screen.queryByTestId("compliance-trend-pending")).toBeNull();
  });

  it("says when the trend will appear while there are fewer than two points", () => {
    const { rerender } = render(<ComplianceTrend label="x" points={[]} />);
    expect(screen.getByTestId("compliance-trend-pending")).toBeInTheDocument();
    rerender(<ComplianceTrend label="x" points={[point("2026-11-28", 50)]} />);
    expect(screen.getByTestId("compliance-trend-pending")).toBeInTheDocument();
  });

  it("leaves out days with nothing applicable", () => {
    render(<ComplianceTrend label="x" points={[point("2026-11-26", null), point("2026-11-27", 50)]} />);
    expect(screen.getByTestId("compliance-trend-pending")).toBeInTheDocument();
  });
});

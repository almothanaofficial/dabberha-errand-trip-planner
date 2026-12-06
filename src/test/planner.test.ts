import { describe, expect, it } from "vitest";

import { availableMinutes, buildPlan, canReview, checkPlan, parseErrands } from "@/lib/planner";

const EXAMPLE = "أبي أشتري هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت.";

describe("planner", () => {
  it("plans the example as 3 stops, 140 SAR, 1h35, with 160 SAR and 25 minutes left", () => {
    const { items } = parseErrands(EXAMPLE);
    const stops = buildPlan(items, "balanced");
    const check = checkPlan(stops, 300, availableMinutes(2, 0));
    expect(stops.map((s) => s.cat)).toEqual(["gift", "coffee", "market"]);
    expect(check).toMatchObject({ cost: 140, minutes: 95, km: 16, remainingBudget: 160, remainingMin: 25, overBudget: false, overTime: false });
  });

  it("flags a plan that costs more than the budget", () => {
    const stops = buildPlan(parseErrands(EXAMPLE).items, "balanced");
    expect(checkPlan(stops, 100, 120).overBudget).toBe(true);
  });

  it("flags a plan that needs more time than the user has", () => {
    const stops = buildPlan(parseErrands(EXAMPLE).items, "balanced");
    expect(checkPlan(stops, 300, 60).overTime).toBe(true);
  });

  it("opens the groceries group with no items when the user only says مقاضي", () => {
    const parsed = parseErrands("أبي مقاضي");
    expect(parsed.marketOpen).toBe(true);
    expect(parsed.items).toHaveLength(0);
  });

  it("allows review only with text, a start point and time above zero; minutes alone count", () => {
    expect(canReview({ text: "كوفي", start: "حي النرجس", hours: 0, minutes: 45 })).toBe(true);
    expect(canReview({ text: "كوفي", start: "حي النرجس", hours: 0, minutes: 0 })).toBe(false);
    expect(canReview({ text: "كوفي", start: " ", hours: 2, minutes: 0 })).toBe(false);
    expect(canReview({ text: "", start: "حي النرجس", hours: 2, minutes: 0 })).toBe(false);
  });
});

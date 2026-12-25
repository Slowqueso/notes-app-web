import { describe, expect, it } from "vitest";
import { localToday, msUntilMidnight } from "./today";

describe("today", () => {
  it("formats the local calendar date", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("measures the time to the next local midnight, across month ends", () => {
    expect(msUntilMidnight(new Date(2026, 0, 31, 23, 0, 0))).toBe(60 * 60 * 1000);
    expect(localToday(new Date(new Date(2026, 0, 31, 23, 0, 0).getTime() + msUntilMidnight(new Date(2026, 0, 31, 23, 0, 0))))).toBe("2026-02-01");
  });
});

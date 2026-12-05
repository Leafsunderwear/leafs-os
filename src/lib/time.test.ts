import { describe, expect, it } from "vitest";
import { addDays, localParts, startOfWeek, zonedToUtc } from "./time";

describe("time helpers (Europe/Amsterdam)", () => {
  it("converts local winter time to UTC (+01:00)", () => {
    expect(zonedToUtc("2026-12-05", "09:30").toISOString()).toBe("2026-12-05T08:30:00.000Z");
  });
  it("converts local summer time to UTC (+02:00)", () => {
    expect(zonedToUtc("2027-07-01", "09:30").toISOString()).toBe("2027-07-01T07:30:00.000Z");
  });
  it("reads local date and minutes back", () => {
    expect(localParts("2026-12-05T23:30:00Z")).toEqual({ date: "2026-12-06", minutes: 30 });
  });
  it("finds Monday and adds days across months", () => {
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

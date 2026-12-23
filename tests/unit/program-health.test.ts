import { describe, expect, it } from "vitest";
import { programHealth } from "@/lib/program-health";

const base = { today: "2026-12-22", start: "2026-12-01", end: "2027-01-31", done: 5, total: 10, overdueTasks: 0 };

describe("program health (D119)", () => {
  it("is planning before the start date", () => {
    expect(programHealth({ ...base, start: "2027-01-05", done: 0 })).toBe("planning");
  });

  it("is overdue once the end date passes with work open, and on track when it's all done", () => {
    expect(programHealth({ ...base, end: "2026-12-20" })).toBe("overdue");
    expect(programHealth({ ...base, end: "2026-12-20", done: 10 })).toBe("on_track");
  });

  it("is at risk with overdue work", () => {
    expect(programHealth({ ...base, overdueTasks: 1 })).toBe("at_risk");
  });

  it("is at risk when progress trails the time gone by more than a quarter", () => {
    // 21 of 61 days gone (34%): 5% done is 29 points behind
    expect(programHealth({ ...base, done: 1, total: 20 })).toBe("at_risk");
    // 34% gone, 20% done: 14 points behind is fine
    expect(programHealth({ ...base, done: 2, total: 10 })).toBe("on_track");
  });

  it("is on track with no dates or no work", () => {
    expect(programHealth({ ...base, start: null, end: null })).toBe("on_track");
    expect(programHealth({ ...base, total: 0, done: 0 })).toBe("on_track");
  });
});

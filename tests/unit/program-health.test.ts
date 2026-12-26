import { describe, expect, it } from "vitest";
import { healthReason, programHealth, timeUsed } from "@/lib/program-health";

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

describe("work against time (D128)", () => {
  const date = (d: string) => d;
  it("measures the share of a program's time gone by, kept between 0 and 1", () => {
    expect(timeUsed({ today: "2026-12-11", start: "2026-12-01", end: "2026-12-21" })).toBe(0.5);
    expect(timeUsed({ today: "2026-11-01", start: "2026-12-01", end: "2026-12-21" })).toBe(0);
    expect(timeUsed({ today: "2027-02-01", start: "2026-12-01", end: "2026-12-21" })).toBe(1);
    expect(timeUsed({ today: "2026-12-11", start: null, end: "2026-12-21" })).toBeNull();
  });

  it("says why a program has its status", () => {
    expect(healthReason({ ...base, start: "2027-01-05", done: 0 }, "planning", date)).toBe("Starts 2027-01-05");
    expect(healthReason({ ...base, overdueTasks: 2 }, "at_risk", date)).toBe("2 overdue");
    expect(healthReason({ ...base, today: "2027-01-20", done: 2 }, "at_risk", date)).toBe("Behind: 20% done, 82% of time used");
    expect(healthReason({ ...base, end: "2026-12-20" }, "overdue", date)).toBe("Ended 2026-12-20, 5 still open");
    expect(healthReason(base, "on_track", date)).toBe("Keeping pace");
    expect(healthReason({ ...base, done: 10 }, "on_track", date)).toBe("All done");
    expect(healthReason({ ...base, done: 0, total: 0 }, "on_track", date)).toBe("No work yet");
  });
});

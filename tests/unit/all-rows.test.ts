import { describe, expect, it } from "vitest";
import { allRows, PAGE_ROWS } from "@/lib/all-rows";

/** A table behind an API that never returns more than PAGE_ROWS at once. */
function table(size: number) {
  const all = Array.from({ length: size }, (_, i) => i);
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: all.slice(from, Math.min(to + 1, from + PAGE_ROWS)), error: null };
  };
  return { all, calls, page };
}

describe("allRows", () => {
  it.each([0, 1, PAGE_ROWS - 1, PAGE_ROWS, PAGE_ROWS + 1, PAGE_ROWS * 2 + 5])("reads all %i rows, once each and in order", async (size) => {
    const t = table(size);
    expect(await allRows(t.page)).toEqual(t.all);
  });

  it("asks once when everything fits in one page", async () => {
    const t = table(12);
    await allRows(t.page);
    expect(t.calls).toEqual([[0, PAGE_ROWS - 1]]);
  });

  it("throws rather than returning part of the list", async () => {
    const error = new Error("offline");
    const page = async (from: number) => (from === 0 ? { data: Array(PAGE_ROWS).fill(0), error: null } : { data: null, error });
    await expect(allRows(page)).rejects.toBe(error);
  });
});

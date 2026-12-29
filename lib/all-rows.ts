// The API returns at most 1,000 rows for one request, whatever limit is asked
// for (max_rows in supabase/config.toml, and the same on hosted Supabase), and
// says nothing when it cuts a list short. Anything that is counted, totalled
// or listed in full reads page by page instead (D130).

export const PAGE_ROWS = 1000;

type Page<T> = { data: T[] | null; error: unknown };

/**
 * Every row of a query. `page` builds the query for rows `from` to `to`
 * (both included); it must sort by something unique, such as `id` last, or
 * rows could repeat or go missing between pages.
 */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_ROWS) return rows;
  }
}

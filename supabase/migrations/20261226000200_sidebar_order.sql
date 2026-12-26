-- Each person can drag the sidebar's pages into their own order (D127). The
-- order is theirs across organizations, so it lives on their profile: a list
-- of page keys ("dashboard", "projects", ...). Pages it doesn't name keep
-- their usual place; keys it names that don't exist are ignored. The existing
-- profiles policies already limit every write to the person's own row.

alter table public.profiles
  add column sidebar_order text[] check (
    sidebar_order is null
    or (
      cardinality(sidebar_order) between 1 and 20
      and array_to_string(sidebar_order, ',') ~ '^[a-z]{1,20}(,[a-z]{1,20})*$'
    )
  );

grant select (sidebar_order) on table public.profiles to authenticated;
grant update (sidebar_order) on table public.profiles to authenticated;

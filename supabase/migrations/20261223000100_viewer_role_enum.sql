-- The read-only viewer role (D119). A new enum value can't be used in the
-- transaction that adds it, so the rules that use it are in the next migration.
alter type public.member_role add value if not exists 'viewer';

-- Apply ONLY in a dedicated Kalash Supabase project after approval.
begin;
create table public.kalash_owner_workspace (
 user_id uuid primary key references auth.users(id) on delete restrict,
 revision bigint not null default 0 check (revision >= 0 and revision < 1000000000),
 data jsonb not null default '{"leads":[],"customers":[],"profile":{"brand":"Kalash Caterers","tagline":"","email":"","phone":"","services":"","about":"","menu":""}}'::jsonb
 check (jsonb_typeof(data)='object' and octet_length(data::text)<=3000000 and jsonb_typeof(data->'leads')='array' and jsonb_typeof(data->'customers')='array' and jsonb_typeof(data->'profile')='object'),
 updated_at timestamptz not null default now()
);
alter table public.kalash_owner_workspace enable row level security;
revoke all on public.kalash_owner_workspace from public,anon,authenticated;
grant select on public.kalash_owner_workspace to authenticated;
grant update(revision,data) on public.kalash_owner_workspace to authenticated;
create policy kalash_owner_read on public.kalash_owner_workspace for select to authenticated using ((select auth.uid())=user_id);
create policy kalash_owner_update on public.kalash_owner_workspace for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function public.kalash_revision_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.revision <> old.revision+1 then raise exception 'Revision must increment by one'; end if;
 new.updated_at=now(); return new;
end $$;
revoke execute on function public.kalash_revision_guard() from public,anon,authenticated;
create trigger kalash_revision_guard before update on public.kalash_owner_workspace for each row execute function public.kalash_revision_guard();
commit;
-- Owner account: create via Supabase Auth dashboard with signups disabled.
-- Provision owner after verifying exact UUID:
-- insert into public.kalash_owner_workspace(user_id) values ('OWNER_UUID');
-- Never grant anonymous read/write or use service role in browser.

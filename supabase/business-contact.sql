-- Kalash single-business deployment. Only the public contact is readable by visitors.
create table public.kalash_business_contact (
 site text primary key check (site='kalash'),
 owner_id uuid not null references public.kalash_owner_workspace(user_id) on delete cascade,
 phone text not null check (phone ~ '^91[6-9][0-9]{9}$')
);
alter table public.kalash_business_contact enable row level security;
revoke all on public.kalash_business_contact from public,anon,authenticated;
grant select (site,phone) on public.kalash_business_contact to anon,authenticated;
grant update (phone) on public.kalash_business_contact to authenticated;
create policy public_contact on public.kalash_business_contact for select to anon,authenticated using (site='kalash');
create policy owner_contact_update on public.kalash_business_contact for update to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
insert into public.kalash_business_contact(site,owner_id,phone)
values ('kalash',(select user_id from public.kalash_owner_workspace),'917357301137');
notify pgrst, 'reload schema';

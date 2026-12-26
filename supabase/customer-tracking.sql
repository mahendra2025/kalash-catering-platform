-- Only the owner can write shares, via the existing workspace RLS.
-- The random key is independent of the public enquiry UUID.
create or replace function public.kalash_track(share_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
   'status', lead->>'status',
   'quote', share->>'quote',
   'until', share->>'until',
   'balance', case when lead->>'status'='Confirmed' and jsonb_typeof(share->'balance')='number' then share->'balance' end
 )
 from public.kalash_owner_workspace w
 cross join lateral jsonb_array_elements(w.data->'leads') lead
 cross join lateral (select lead->'clientShare' as share) s
 where share_key ~ '^[0-9a-f]{64}$' and share->>'key'=share_key
   and (share->>'until')::bigint > extract(epoch from now())*1000
   and length(share->>'quote') between 1 and 48000
 limit 1
$$;
revoke all on function public.kalash_track(text) from public, authenticated;
grant execute on function public.kalash_track(text) to anon;

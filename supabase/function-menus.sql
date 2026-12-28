alter table public.kalash_enquiries add column functions jsonb;
grant insert(functions) on public.kalash_enquiries to anon;
grant select(functions) on public.kalash_enquiries to authenticated;

create function kalash_internal.check_function_menus() returns trigger
language plpgsql set search_path='' as $$
declare f jsonb; d jsonb; prev date:=new.event_date;
begin
 if new.functions is null then return new; end if;
 if jsonb_typeof(new.functions)<>'array' or jsonb_array_length(new.functions) not between 1 and 30
    or octet_length(new.functions::text)>55000 then raise exception 'Invalid schedule'; end if;
 for f in select value from jsonb_array_elements(new.functions) loop
  if not coalesce(jsonb_typeof(f)='object' and
    (f-array['date','name','meal','timing','pax','food','dishes'])='{}'::jsonb and
    f->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and (f->>'date')::date between prev and (now() at time zone 'Asia/Kolkata')::date+3650 and
    jsonb_typeof(f->'name')='string' and length(trim(f->>'name')) between 1 and 100 and f->>'name' !~ '[[:cntrl:]]' and
    f->>'meal' in ('Breakfast','Lunch','Snacks','Dinner') and
    f->>'timing' ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$' and
    jsonb_typeof(f->'pax')='number' and f->>'pax' ~ '^[0-9]+$' and (f->>'pax')::integer between 1 and 100000 and
    f->>'food' in ('Pure vegetarian','Jain','Swaminarayan','Custom vegetarian') and
    jsonb_typeof(f->'dishes')='array' and jsonb_array_length(f->'dishes')<=150,false)
    then raise exception 'Invalid function details'; end if;
  prev:=(f->>'date')::date;
  for d in select value from jsonb_array_elements(f->'dishes') loop
   if jsonb_typeof(d)<>'string' or length(trim(d#>>'{}')) not between 1 and 160 or (d#>>'{}') ~ '[[:cntrl:]]'
    then raise exception 'Invalid function dish'; end if;
  end loop;
 end loop;
 if not (new.functions->0 @> jsonb_build_object('date',new.event_date,'food',new.food,'pax',new.pax)
    and new.functions->0->'dishes'=to_jsonb(new.dishes)) then raise exception 'Inconsistent event'; end if;
 return new;
end $$;
create trigger check_function_menus before insert on public.kalash_enquiries for each row execute function kalash_internal.check_function_menus();

CREATE OR REPLACE FUNCTION public.kalash_sync_enquiries()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); w public.kalash_owner_workspace%rowtype; e public.kalash_enquiries%rowtype; doc jsonb; candidate jsonb; added integer:=0; processed integer:=0; pending boolean;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select * into w from public.kalash_owner_workspace where user_id=uid for update;
 if not found then raise exception 'No authorized workspace'; end if;
 doc:=w.data;
 for e in select * from public.kalash_enquiries where owner_id=uid and imported_at is null order by received_at,id limit 100 for update loop
  if not exists(select 1 from jsonb_array_elements(doc->'leads') v where v->>'id'=e.id::text) then
   candidate:=jsonb_set(doc,'{leads}',(doc->'leads')||jsonb_build_array(jsonb_build_object('id',e.id::text,'name',e.name,'mobile',e.mobile,'type',e.event_type,'date',e.event_date::text,'pax',e.pax,'venue',e.venue,'food',e.food,'notes',e.notes,'source','Kalash landing page','menu',array_to_string(e.dishes,E'\n'),'status','New','rate',0,'advance',0) ||
    case when e.functions is null then '{}'::jsonb
    when jsonb_array_length(e.functions)=1 then jsonb_build_object('work',jsonb_build_object(
     'function',e.functions->0->>'name','timing',e.functions->0->>'timing','meal',e.functions->0->>'meal'))
    else jsonb_build_object('work',jsonb_build_object('multi',jsonb_build_object(
     'enabled',true,'margin',coalesce(doc#>'{autoCost,margin}','20'::jsonb),'terms','',
     'functions',(select jsonb_agg(jsonb_build_object(
       'id',e.id::text||'-'||ord,'date',f->>'date','name',f->>'name','meal',f->>'meal',
       'food',f->>'food','timing',f->>'timing','pax',f->'pax','sellRate','',
       'manualRates','{}'::jsonb,'packRows','[]'::jsonb,
       'menu',array_to_string(array(select jsonb_array_elements_text(f->'dishes')),E'\n')
     ) order by ord) from jsonb_array_elements(e.functions) with ordinality a(f,ord))
    ))) end));
   if not exists(select 1 from jsonb_array_elements(candidate->'customers') v where v->>'mobile'=e.mobile) then
    candidate:=jsonb_set(candidate,'{customers}',(candidate->'customers')||jsonb_build_array(jsonb_build_object('name',e.name,'mobile',e.mobile)));
   end if;
   if jsonb_array_length(candidate->'leads')>3000 or jsonb_array_length(candidate->'customers')>3000 or octet_length(candidate::text)>3000000 then exit; end if;
   doc:=candidate;added:=added+1;
  end if;
  update public.kalash_enquiries set imported_at=now() where id=e.id and owner_id=uid;
  processed:=processed+1;
 end loop;
 if added>0 then update public.kalash_owner_workspace set data=doc,revision=w.revision+1 where user_id=uid returning * into w; end if;
 select exists(select 1 from public.kalash_enquiries where owner_id=uid and imported_at is null) into pending;
 return jsonb_build_object('workspace',jsonb_build_object('revision',w.revision,'data',w.data,'updated_at',w.updated_at),'imported',added,'processed',processed,'pending',pending);
end $function$;
notify pgrst,'reload schema';

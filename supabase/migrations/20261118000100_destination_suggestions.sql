begin;
create schema if not exists cyclebud_review;
revoke all on schema cyclebud_review from public,anon;
grant usage on schema cyclebud_review to authenticated;
create table cyclebud_review.destination_suggestions (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 place_name text not null check (length(trim(place_name)) between 1 and 80),
 county text not null check (length(trim(county)) between 1 and 60),
 category text not null check(category in ('Café','Scenic view','Water refill','Bike shop','Trailhead')),
 lat double precision not null check(lat between -85 and 85),
 lng double precision not null check(lng between -180 and 180),
 received_at timestamptz not null default now(),
 unique(owner_id,place_name,county,category,lat,lng)
);
alter table cyclebud_review.destination_suggestions enable row level security;
revoke all on cyclebud_review.destination_suggestions from public,anon,authenticated;
grant select,insert(owner_id,place_name,county,category,lat,lng) on cyclebud_review.destination_suggestions to authenticated;
create policy own_read on cyclebud_review.destination_suggestions for select to authenticated using(owner_id=(select auth.uid()));
create policy own_insert on cyclebud_review.destination_suggestions for insert to authenticated with check(owner_id=(select auth.uid()));
create function public.submit_destination_suggestion(p_owner uuid,p_name text,p_county text,p_category text,p_lat double precision,p_lng double precision)
returns uuid language plpgsql volatile security invoker set search_path='' as $$
declare receipt uuid;
begin
 if auth.uid() is null or auth.uid() is distinct from p_owner then raise exception 'Account mismatch' using errcode='42501'; end if;
 insert into cyclebud_review.destination_suggestions(owner_id,place_name,county,category,lat,lng)
 values(p_owner,trim(p_name),trim(p_county),p_category,p_lat,p_lng)
 on conflict(owner_id,place_name,county,category,lat,lng) do nothing returning id into receipt;
 if receipt is null then
   select id into strict receipt from cyclebud_review.destination_suggestions
   where owner_id=p_owner and place_name=trim(p_name) and county=trim(p_county) and category=p_category and lat=p_lat and lng=p_lng;
 end if;
 return receipt;
end $$;
revoke all on function public.submit_destination_suggestion(uuid,text,text,text,double precision,double precision) from public,anon;
grant execute on function public.submit_destination_suggestion(uuid,text,text,text,double precision,double precision) to authenticated;
commit;

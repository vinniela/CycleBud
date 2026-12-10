begin;
create table cyclebud_review.reviewers (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table cyclebud_review.accepted_places (
 id uuid primary key default gen_random_uuid(), place_name text not null, county text not null,
 category text not null, lat double precision not null, lng double precision not null,
 unique (place_name,county,category,lat,lng)
);
alter table cyclebud_review.reviewers enable row level security;
alter table cyclebud_review.accepted_places enable row level security;
revoke all on cyclebud_review.reviewers,cyclebud_review.accepted_places from public, anon, authenticated;
alter table cyclebud_review.destination_suggestions
 add column outcome text not null default 'pending' check(outcome in ('pending','approved','merged','declined')),
 add column reason text, add column accepted_id uuid references cyclebud_review.accepted_places(id),
 add column reviewed_at timestamptz, add column reviewed_by uuid references auth.users(id) on delete set null,
 add constraint decision_shape check(
 (outcome='pending' and reviewed_at is null and reviewed_by is null and reason is null and accepted_id is null) or
 (outcome in ('approved','merged') and reviewed_at is not null and accepted_id is not null and reason is null) or
 (outcome='declined' and reviewed_at is not null and reason is not null and length(trim(reason)) between 1 and 400 and accepted_id is null));
create index suggestion_owner_list on cyclebud_review.destination_suggestions(owner_id,id);
create index suggestion_queue on cyclebud_review.destination_suggestions(id) where outcome='pending';
-- Intake's table-wide SELECT would expose new internal columns to a client with SQL/schema access.
revoke select on cyclebud_review.destination_suggestions from authenticated;
grant select(id,owner_id,place_name,county,category,lat,lng) on cyclebud_review.destination_suggestions to authenticated;
create function public.destination_review_page(p_owner uuid,p_view text,p_after uuid default null,p_search text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare reviewer boolean; items jsonb;
begin
 if auth.uid() is null or auth.uid() is distinct from p_owner then raise exception 'Account mismatch' using errcode='42501'; end if;
 select exists(select 1 from cyclebud_review.reviewers where user_id=p_owner) into reviewer;
 if p_view in ('inbox','targets') and not reviewer then raise exception 'Reviewer access required' using errcode='42501';end if;
 if p_view='targets' then
  select coalesce(jsonb_agg(to_jsonb(q) order by id),'[]'::jsonb) into items from
  (select id,place_name,county,category,lat,lng from cyclebud_review.accepted_places
   where (p_after is null or id>p_after) and strpos(lower(place_name||' '||county),lower(left(coalesce(p_search,''),100)))>0 order by id limit 21) q;
 elsif p_view in ('mine','inbox') then
  select coalesce(jsonb_agg(to_jsonb(q) order by id),'[]'::jsonb) into items from
  (select s.id,s.place_name,s.county,s.category,s.lat,s.lng,s.outcome,s.reason,s.received_at,s.reviewed_at,a.place_name as matched_name
   from cyclebud_review.destination_suggestions s left join cyclebud_review.accepted_places a on s.accepted_id=a.id
   where ((p_view='mine' and s.owner_id=p_owner) or (p_view='inbox' and s.owner_id<>p_owner and s.outcome='pending'))
   and (p_after is null or s.id>p_after) order by s.id limit 21) q;
 else raise exception 'Unknown view';end if;
 return jsonb_build_object('reviewer',reviewer,'rows',items);
end $$;
create function public.decide_destination(p_owner uuid,p_id uuid,p_action text,p_target uuid default null,p_reason text default null)
returns text language plpgsql security definer set search_path='' as $$
declare s cyclebud_review.destination_suggestions; dest uuid; why text:=nullif(trim(p_reason),'');
begin
 if auth.uid() is null or auth.uid() is distinct from p_owner or not exists(select 1 from cyclebud_review.reviewers where user_id=p_owner)
 then raise exception 'Reviewer access required' using errcode='42501';end if;
 if p_action is null or p_action not in ('approved','declined','merged') or (p_action='merged')<>(p_target is not null)
 or (p_action='declined')<>(why is not null) or length(why)>400 then raise exception 'Invalid decision';end if;
 select * into strict s from cyclebud_review.destination_suggestions where id=p_id for update;
 if s.owner_id=p_owner then raise exception 'Cannot review your own submission' using errcode='42501';end if;
 if s.outcome<>'pending' then
  if s.reviewed_by=p_owner and s.outcome=p_action and s.reason is not distinct from why and
    (p_action<>'merged' or s.accepted_id=p_target) then return s.outcome;end if;
  raise exception 'Submission already decided';end if;
 if p_action='approved' then
  insert into cyclebud_review.accepted_places(place_name,county,category,lat,lng) values(s.place_name,s.county,s.category,s.lat,s.lng)
   on conflict do nothing returning id into dest;
  if dest is null then raise exception 'Identical approved place exists. Choose Merge.';end if;
 elsif p_action='merged' then select id into strict dest from cyclebud_review.accepted_places where id=p_target;
 end if;
 update cyclebud_review.destination_suggestions set outcome=p_action,accepted_id=dest,reason=why,reviewed_by=p_owner,reviewed_at=now() where id=p_id;
 return p_action;
end $$;
revoke all on function public.destination_review_page(uuid,text,uuid,text),public.decide_destination(uuid,uuid,text,uuid,text) from public,anon;
grant execute on function public.destination_review_page(uuid,text,uuid,text),public.decide_destination(uuid,uuid,text,uuid,text) to authenticated;
commit;

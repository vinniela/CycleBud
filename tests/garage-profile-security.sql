begin;
-- All fixture rows and any trigger side effects are rolled back.
select set_config('cyclebud_test.owner_a',(select id::text from auth.users order by id limit 1),true);
select set_config('cyclebud_test.owner_b',(select id::text from auth.users order by id offset 1 limit 1),true);
select set_config('cyclebud_test.bike_a',gen_random_uuid()::text,true);
select set_config('cyclebud_test.bike_b',gen_random_uuid()::text,true);
select set_config('cyclebud_test.ride',gen_random_uuid()::text,true);
create temp table baseline_metrics as select * from public.bike_activity_metrics;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('cyclebud_test.owner_a'),true);
insert into public.bikes(id,user_id,name,type,notes,frame_identifier,ownership_date)
values(current_setting('cyclebud_test.bike_a')::uuid,auth.uid(),'Garage verification fixture','commuter','Test note','Test frame',current_date);
insert into public.rides(id,user_id,bike_id,status,started_at,ended_at,distance_km)
values(current_setting('cyclebud_test.ride')::uuid,auth.uid(),current_setting('cyclebud_test.bike_a')::uuid,'completed',now()-interval '10 minutes',now(),2.5);
do $test$
declare b public.bikes; retired_time timestamptz;
begin
  select * into b from public.set_bike_retired(current_setting('cyclebud_test.bike_a')::uuid,true);
  if b.retired_at is null then raise exception 'Retirement failed'; end if;
  retired_time:=b.retired_at;
  select * into b from public.set_bike_retired(b.id,true);
  if b.retired_at<>retired_time then raise exception 'Retry changed retirement time'; end if;
  if (select recorded_activity_km from public.bike_activity_metrics where bike_id=b.id)<>2.5 then raise exception 'Mileage changed'; end if;
  if not exists(select 1 from public.rides where id=current_setting('cyclebud_test.ride')::uuid and bike_id=b.id) then raise exception 'Ride link lost'; end if;
  update public.bikes set name='Edited retired fixture',notes=null where id=b.id;
  if not exists(select 1 from public.bikes where id=b.id and retired_at=retired_time and notes is null) then raise exception 'Profile edit reactivated bike'; end if;
  select * into b from public.set_bike_retired(b.id,false);
  if b.retired_at is not null then raise exception 'Restore failed'; end if;
  begin
    update public.bikes set name='   ' where id=b.id;
    raise exception 'Blank name accepted';
  exception when check_violation then null; end;
  begin
    update public.bikes set ownership_date=current_date+1 where id=b.id;
    raise exception 'Future date accepted';
  exception when check_violation then null; end;
  begin
    update public.bikes set frame_identifier=repeat('x',121) where id=b.id;
    raise exception 'Oversized frame identifier accepted';
  exception when check_violation then null; end;
  begin
    update public.bikes set user_id=current_setting('cyclebud_test.owner_b')::uuid where id=b.id;
    raise exception 'Owner reassignment accepted';
  exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub',current_setting('cyclebud_test.owner_b'),true);
insert into public.bikes(id,user_id,name,type) values(current_setting('cyclebud_test.bike_b')::uuid,auth.uid(),'Required fields fixture','other');
do $test$
declare changed integer;
begin
  if exists(select 1 from public.bikes where id=current_setting('cyclebud_test.bike_a')::uuid) then raise exception 'Cross-user profile read'; end if;
  if exists(select 1 from public.bike_activity_metrics where bike_id=current_setting('cyclebud_test.bike_a')::uuid) then raise exception 'Cross-user metrics read'; end if;
  update public.bikes set notes='Cross-owner write' where id=current_setting('cyclebud_test.bike_a')::uuid;
  get diagnostics changed=row_count;
  if changed<>0 then raise exception 'Cross-user update'; end if;
  begin
    perform public.set_bike_retired(current_setting('cyclebud_test.bike_a')::uuid,true);
    raise exception 'Cross-user retirement accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.bikes(user_id,name,type) values(current_setting('cyclebud_test.owner_a')::uuid,'Foreign','other');
    raise exception 'Cross-user insert accepted';
  exception when insufficient_privilege then null; end;
end $test$;
reset role;
do $test$
begin
 if exists ((select * from baseline_metrics) except (select * from public.bike_activity_metrics)) then raise exception 'Existing metrics changed'; end if;
 if has_function_privilege('anon','public.set_bike_retired(uuid,boolean)','EXECUTE') then raise exception 'Anonymous retirement allowed'; end if;
 if not (select relrowsecurity from pg_class where oid='public.bikes'::regclass) then raise exception 'RLS disabled'; end if;
end $test$;
select 'PASS: profile validation, owner isolation, retirement, retry, restoration, ride linkage and mileage preservation; fixture transaction rolled back' as result;
rollback;

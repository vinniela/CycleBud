-- Run only by authorized engineering against the linked project.
-- Synthetic fixtures and role simulation; no real user data is read.
begin;
set local statement_timeout = '10s';
do $$ begin
 perform set_config('contain.a',gen_random_uuid()::text,true);
 perform set_config('contain.b',gen_random_uuid()::text,true);
 perform set_config('contain.ride',gen_random_uuid()::text,true);
 perform set_config('contain.route',gen_random_uuid()::text,true);
 insert into auth.users(id) values(current_setting('contain.a')::uuid),(current_setting('contain.b')::uuid);
 insert into public.routes(id,owner_id,name,published,geometry_public)
 values(current_setting('contain.route')::uuid,current_setting('contain.a')::uuid,'Synthetic containment fixture',true,gis.st_geomfromtext('LINESTRING(0 0,0.001 0)',4326));
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('contain.a'),true);
do $$ declare v jsonb; begin
 insert into public.rides(id,user_id,status,visibility,started_at,ended_at,duration_sec,moving_time_sec)
 values(current_setting('contain.ride')::uuid,auth.uid(),'completed','private',now()-interval '10 seconds',now(),10,10);
 v:=public.set_ride_geometry_v2(current_setting('contain.ride')::uuid,
   '{"type":"LineString","coordinates":[[0,0],[0.001,0]]}'::jsonb,array[1000,4000]::bigint[],array[]::integer[],5);
 if (v->>'point_count')::int<>2 or (v->>'distance_km')::numeric<=0 then raise exception 'Ride geometry sync failed';end if;
 if not exists(select 1 from public.rides_api where id=current_setting('contain.ride')::uuid) then raise exception 'Owner ride access failed';end if;
 insert into public.ride_recording_details(ride_id,user_id,payload) values(current_setting('contain.ride')::uuid,auth.uid(),'{}'::jsonb);
 begin
  perform public.create_route_from_ride(current_setting('contain.ride')::uuid,'Blocked fixture','','moderate','unknown',0,0,true);
  raise exception 'Client RPC unexpectedly allowed';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.routes(owner_id,name,published) values(auth.uid(),'Blocked fixture',true);
  raise exception 'Direct route INSERT unexpectedly allowed';
 exception when insufficient_privilege then null;end;
 begin
  update public.routes set name='Blocked edit' where id=current_setting('contain.route')::uuid;
  raise exception 'Direct route UPDATE unexpectedly allowed';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.routes_api(name,published) values('Blocked view fixture',true);
  raise exception 'View INSERT unexpectedly allowed';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('contain.b'),true);
do $$ begin
 if exists(select 1 from public.rides_api where id=current_setting('contain.ride')::uuid) then raise exception 'Cross-account private ride exposed';end if;
 if exists(select 1 from public.ride_recording_details where ride_id=current_setting('contain.ride')::uuid) then raise exception 'Cross-account recording details exposed';end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if exists(select 1 from public.rides_api where id=current_setting('contain.ride')::uuid) then raise exception 'Anonymous private ride exposed';end if;
 if not exists(select 1 from public.routes_api where id=current_setting('contain.route')::uuid) then raise exception 'Existing published route read failed';end if;
 begin
  perform public.create_route_from_ride(current_setting('contain.ride')::uuid,'Blocked anon','','moderate','unknown',0,0,true);
  raise exception 'Anonymous route RPC unexpectedly allowed';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'PASS: client route writes/RPC denied; owner ride geometry sync and details backup allowed; cross-account/anon private ride isolation; public route read preserved; synthetic fixtures rolled back' as result;
rollback;

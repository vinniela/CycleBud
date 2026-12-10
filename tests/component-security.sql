begin;
select set_config('test.a',(select id::text from auth.users order by id limit 1),true);
select set_config('test.b',(select id::text from auth.users order by id offset 1 limit 1),true);
select set_config('test.bike',gen_random_uuid()::text,true);
select set_config('test.item',gen_random_uuid()::text,true);
select set_config('test.install',gen_random_uuid()::text,true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.a'),true);
insert into public.bikes(id,user_id,name,type) values(current_setting('test.bike')::uuid,auth.uid(),'Component test','other');
select public.save_garage_component(current_setting('test.item')::uuid,current_setting('test.install')::uuid,current_setting('test.bike')::uuid,'chain','Brand','Model',100,'note','observation',null);
do $$ declare v record; begin
 select * into v from public.bike_component_status where id=current_setting('test.install')::uuid;
 if v.activity_km_since_install is not null or v.activity_km_since_check is not null or v.maintenance_status<>'setup' or v.installed_at is not null then raise exception 'Unknown baseline falsely calculated'; end if;
 perform public.save_garage_component(current_setting('test.item')::uuid,current_setting('test.install')::uuid,current_setting('test.bike')::uuid,'chain','Brand','Model',100,'note','observation',null);
 if (select count(*) from public.bike_components where id=current_setting('test.install')::uuid)<>1 then raise exception 'Retry duplicated'; end if;
 perform public.remove_garage_component(current_setting('test.install')::uuid);
 perform public.remove_garage_component(current_setting('test.install')::uuid);
 if not exists(select 1 from public.bike_components where id=current_setting('test.install')::uuid and not is_active and removed_at is not null) then raise exception 'History lost'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.b'),true);
do $$ begin
 if exists(select 1 from public.garage_component_items where id=current_setting('test.item')::uuid) then raise exception 'Other user can read item'; end if;
 if exists(select 1 from public.bike_components where id=current_setting('test.install')::uuid) then raise exception 'Other user can read installation'; end if;
 begin perform public.remove_garage_component(current_setting('test.install')::uuid); raise exception 'Other user can remove'; exception when insufficient_privilege then null; end;
 begin perform public.save_garage_component(gen_random_uuid(),gen_random_uuid(),current_setting('test.bike')::uuid,'chain','','',null,'','',null); raise exception 'Other user can add'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: unknown mileage, idempotent save/removal, retained history and two-account isolation; fixtures rolled back' result;
rollback;

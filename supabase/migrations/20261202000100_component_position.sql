begin;
alter table public.bike_components
 add column mount_end text check (mount_end in ('front','rear')),
 add column mount_side text check (mount_side in ('left','right'));
create function public.save_positioned_component(p_item_id uuid,p_install_id uuid,p_bike_id uuid,p_category text,p_brand text,p_model text,p_cost numeric,p_notes text,p_condition text,p_installed_on date,p_end text default null,p_side text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare saved uuid;
begin
 saved := public.save_garage_component(p_item_id,p_install_id,p_bike_id,p_category,p_brand,p_model,p_cost,p_notes,p_condition,p_installed_on);
 update public.bike_components set mount_end=p_end,mount_side=p_side
 where id=saved and bike_id=p_bike_id and component_item_id=p_item_id
 and exists(select 1 from public.bikes b where b.id=p_bike_id and b.user_id=(select auth.uid()));
 if not found then raise exception 'Installation unavailable'; end if;
 return saved;
end $$;
revoke all on function public.save_positioned_component(uuid,uuid,uuid,text,text,text,numeric,text,text,date,text,text) from public,anon;
grant execute on function public.save_positioned_component(uuid,uuid,uuid,text,text,text,numeric,text,text,date,text,text) to authenticated;
commit;

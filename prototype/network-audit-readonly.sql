-- Read-only reference-data inventory. Raw lengths below are NOT eligible network denominators.
-- Current schema has no immutable network version; coverage must remain withheld.
select jsonb_build_object(
 'coverage_enabled',false,
 'gate','Network identity, eligibility, duplicates, and real-road matching require validation',
 'reference_rows',(select count(*) from public.road_segments),
 'county_boundaries',(select count(*) from public.counties where boundary is not null),
 'srids',(select jsonb_agg(x) from (select gis.st_srid(geometry) srid,count(*) from public.road_segments group by 1)x),
 'classes',(select jsonb_agg(x) from (select road_class,count(*) records,
   sum(case when gis.st_isvalid(geometry) and not gis.st_isempty(geometry) then gis.st_length(geometry::gis.geography) end) raw_length_m_not_denominator
   from public.road_segments group by road_class)x),
 'missing_provenance',(select count(*) from public.road_segments where source_ref is null or source_updated_at is null),
 'exact_geometry_duplicates',(select coalesce(sum(n-1),0) from (select count(*) n from public.road_segments group by md5(gis.st_asewkb(gis.st_normalize(geometry))) having count(*)>1)x),
 'coverage_percent',null
) as network_audit;

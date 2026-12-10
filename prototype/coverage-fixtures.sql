-- READ-ONLY PHASE-1 PROTOTYPE. All roads/observations below are SYNTHETIC.
-- Does not write rides, Garage, schema or derived coverage. Not a production matcher.
-- Metric planar fixture coordinates use SRID 32737; never interpret 4326 degrees as metres.
with
roads(id,network,geom) as (values
 ('main','fixture-v1',gis.st_geomfromtext('LINESTRING(400000 9850000,401000 9850000)',32737)),
 ('parallel-a','fixture-v1',gis.st_geomfromtext('LINESTRING(400000 9850300,401000 9850300)',32737)),
 ('parallel-b','fixture-v1',gis.st_geomfromtext('LINESTRING(400000 9850308,401000 9850308)',32737)),
 ('junction','fixture-v1',gis.st_geomfromtext('LINESTRING(400500 9849900,400500 9850100)',32737))
),
cases(name,a,b,y,steps,dt_ms,accuracy_m,break_before) as (values
 ('partial',0.0,400.0,0.0,8,3000,5.0,false),
 ('overlap',200.0,600.0,0.0,8,3000,5.0,false),
 ('full',0.0,1000.0,0.0,20,3000,5.0,false),
 ('reverse',1000.0,0.0,0.0,20,3000,5.0,false),
 ('parallel',100.0,400.0,304.0,6,3000,5.0,false),
 ('unmatched',100.0,400.0,1000.0,6,3000,5.0,false),
 ('bad_accuracy',0.0,300.0,0.0,6,3000,100.0,false),
 ('gap',0.0,300.0,0.0,6,30000,5.0,false),
 ('pause',0.0,50.0,0.0,1,3000,5.0,true),
 ('duplicate_time',0.0,50.0,0.0,1,0,5.0,false)
),
edges as (
 select c.*,i,
 gis.st_setsrid(gis.st_makepoint(400000+a+(b-a)*(i-1)/steps,9850000+y),32737) p0,
 gis.st_setsrid(gis.st_makepoint(400000+a+(b-a)*i/steps,9850000+y),32737) p1
 from cases c cross join lateral generate_series(1,steps) i
),
quality as (
 select e.*,gis.st_makeline(p0,p1) edge,
 (dt_ms>0 and dt_ms<=15000 and accuracy_m between 0 and 10 and not break_before and
 gis.st_distance(p0,p1)/greatest(dt_ms/1000.0,0.001)<=25) usable
 from edges e
),
located as (
 select e.name,e.i,e.edge,r.id,r.geom,
 gis.st_linelocatepoint(r.geom,e.p0) f0,gis.st_linelocatepoint(r.geom,e.p1) f1
 from quality e join roads r on e.usable
 and gis.st_dwithin(e.p0,r.geom,greatest(8.0,e.accuracy_m*2))
 and gis.st_dwithin(e.p1,r.geom,greatest(8.0,e.accuracy_m*2))
 and gis.st_dwithin(gis.st_lineinterpolatepoint(e.edge,.5),r.geom,greatest(8.0,e.accuracy_m*2))
 where r.network='fixture-v1' and gis.st_isvalid(r.geom) and not gis.st_isempty(r.geom)
),
substrings as (
 select *,gis.st_linesubstring(geom,least(f0,f1),greatest(f0,f1)) covered from located where abs(f1-f0)>0.000001
),
candidates as (
 select * from substrings where gis.st_length(covered) between gis.st_length(edge)*.5 and gis.st_length(edge)*1.8
 and abs(cos(gis.st_azimuth(gis.st_startpoint(edge),gis.st_endpoint(edge))-
 gis.st_azimuth(gis.st_startpoint(covered),gis.st_endpoint(covered))))>=cos(radians(35.0))
),
decisions as (
 select q.name,q.i,q.usable,count(c.id) choices,
 case when count(c.id)=1 then 'confirmed' when count(c.id)>1 then 'ambiguous' else 'unmatched' end outcome
 from quality q left join candidates c on c.name=q.name and c.i=q.i group by q.name,q.i,q.usable
),
confirmed as (
 select c.* from candidates c join decisions d on d.name=c.name and d.i=c.i where d.outcome='confirmed'
),
scenarios(label,case_name) as (values
 ('first_400m','partial'),
 ('overlap_total_600m','partial'),('overlap_total_600m','overlap'),
 ('full_total_1000m','partial'),('full_total_1000m','overlap'),('full_total_1000m','full'),
 ('reverse_does_not_double','full'),('reverse_does_not_double','reverse'),
 ('repeat_processing','partial'),('repeat_processing','partial'),
 ('ambiguous_withheld','parallel'),('unmatched_withheld','unmatched'),
 ('bad_accuracy_withheld','bad_accuracy'),('gap_withheld','gap'),('pause_withheld','pause'),('invalid_time_withheld','duplicate_time')
),
merged as (
 select s.label,c.id,gis.st_unaryunion(gis.st_collect(c.covered)) covered
 from scenarios s join confirmed c on c.name=s.case_name group by s.label,c.id
),
measured as (select label,sum(gis.st_length(covered)) metres from merged group by label),
expected(label,metres) as (values
 ('first_400m',400.0),('overlap_total_600m',600.0),('full_total_1000m',1000.0),
 ('reverse_does_not_double',1000.0),('repeat_processing',400.0),('ambiguous_withheld',0.0),
 ('unmatched_withheld',0.0),('bad_accuracy_withheld',0.0),('gap_withheld',0.0),('pause_withheld',0.0),('invalid_time_withheld',0.0)
),
county_fixtures(code,boundary) as (values
 ('left',gis.st_makeenvelope(399999,9849990,400500,9850010,32737)),
 ('right',gis.st_makeenvelope(400500,9849990,401001,9850010,32737))
),
county_lengths as (
 select c.code,gis.st_length(gis.st_collectionextract(gis.st_intersection(r.geom,c.boundary),2)) metres
 from county_fixtures c cross join roads r where r.id='main'
),
checks as (
 select e.label,coalesce(m.metres,0) actual_m,e.metres expected_m,abs(coalesce(m.metres,0)-e.metres)<.001 passed
 from expected e left join measured m using(label)
 union all select 'county_'||code,metres,500.0,abs(metres-500)<.001 from county_lengths
 union all select 'county_sum',sum(metres),1000.0,abs(sum(metres)-1000)<.001 from county_lengths
 union all select 'duplicate_denominator_union',gis.st_length(gis.st_unaryunion(gis.st_collect(geom))),1000.0,
 abs(gis.st_length(gis.st_unaryunion(gis.st_collect(geom)))-1000)<.001 from (select geom from roads where id='main' union all select gis.st_reverse(geom) from roads where id='main') duplicates
)
select jsonb_build_object('fixture_only',true,'network','fixture-v1','production_enabled',false,
 'all_passed',bool_and(passed),'checks',jsonb_agg(jsonb_build_object('case',label,'actual_m',actual_m,'expected_m',expected_m,'passed',passed) order by label),
 'ambiguous_edges',(select count(*) from decisions where outcome='ambiguous'),
 'invalid_evidence_edges',(select count(*) from decisions where not usable)) as fixture_result from checks;

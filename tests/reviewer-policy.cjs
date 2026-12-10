// Runs only against a new disposable in-memory PostgreSQL instance, never a project URL.
const {PGlite}=require(process.env.CYCLEBUD_PGLITE||'@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{const db=new PGlite(),a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
try{
 await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;`)
 await db.exec(fs.readFileSync('supabase/migrations/20261118000100_destination_suggestions.sql','utf8'))
 await db.exec(fs.readFileSync('supabase/migrations/20261118000200_destination_review.sql','utf8'))
 const c='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
 await db.exec(`insert into auth.users values ('${c}');insert into cyclebud_review.reviewers values ('${b}'),('${c}');`)
 const as=async(role,id)=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
 const submit=async(owner,lat=-1,cat='Café')=>(await db.query('select public.submit_destination_suggestion($1,$2,$3,$4,$5,$6) id',[owner,'Test stop','Example',cat,lat,36])).rows[0].id

 const list=async(owner,mode,after=null,search='')=>(await db.query('select public.destination_review_page($1,$2,$3,$4) v',[owner,mode,after,search])).rows[0].v
 const decide=async(owner,id,action,target=null,reason=null)=>(await db.query('select public.decide_destination($1,$2,$3,$4,$5) v',[owner,id,action,target,reason])).rows[0].v
 await as('anon','');await assert.rejects(list(a,'mine'),/permission denied/i)
 await as('authenticated',a);const first=await submit(a),second=await submit(a,-2),third=await submit(a,-3)
 assert.equal((await list(a,'mine')).rows.length,3);assert.equal((await list(a,'mine')).reviewer,false)
 await assert.rejects(list(a,'inbox'),/reviewer access/i);await assert.rejects(list(b,'mine'),/mismatch/i)
 await assert.rejects(decide(a,first,'approved'),/reviewer access/i)
 await assert.rejects(db.exec(`insert into cyclebud_review.reviewers values ('${a}')`),/permission denied/i)
 await assert.rejects(db.exec("update cyclebud_review.destination_suggestions set outcome='approved'"),/permission denied/i)
 await as('authenticated',b);const mine=await submit(b);const inbox=await list(b,'inbox');assert.equal(inbox.reviewer,true);assert.equal(inbox.rows.length,3);assert(!('owner_id' in inbox.rows[0]))
 await assert.rejects(decide(b,mine,'approved'),/own submission/i);await assert.rejects(decide(b,first,'merged',first),/no rows/i)
 assert.equal(await decide(b,first,'approved'),'approved');assert.equal(await decide(b,first,'approved'),'approved')
 const targets=await list(b,'targets',null,'test stop');assert.equal(targets.rows.length,1);assert.equal((await list(b,'targets',null,'missing')).rows.length,0)
 assert.equal(await decide(b,second,'merged',targets.rows[0].id),'merged')
 await assert.rejects(decide(b,third,'declined',null,'   '),/invalid decision/i)
 assert.equal(await decide(b,third,'declined',null,'Access is private.'),'declined')
 await as('authenticated',c);await assert.rejects(decide(c,third,'approved'),/already decided/i)
 await assert.rejects(decide(c,mine,'approved'),/Identical approved place/);assert.equal(await decide(c,mine,'merged',targets.rows[0].id),'merged')
 await as('authenticated',a);assert.equal(await submit(a),first);const records=(await list(a,'mine')).rows
 assert.equal(records.find(r=>r.id===first).outcome,'approved');assert.equal(records.find(r=>r.id===second).matched_name,'Test stop');assert.equal(records.find(r=>r.id===third).reason,'Access is private.')
 await assert.rejects(list(a,'targets'),/reviewer access/i)
 for(let n=1;n<=23;n++)await submit(a,n)
 const pg1=(await list(a,'mine')).rows;assert.equal(pg1.length,21);const pg2=(await list(a,'mine',pg1[19].id)).rows
 assert.equal(new Set([...pg1.slice(0,20),...pg2].map(r=>r.id)).size,26)
 console.log('PASS SQL reviewer gates, self-review, privilege isolation, original intake compatibility, approval replay, duplicate merge, reason, competing reviewer, owner feedback and pagination')
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1})

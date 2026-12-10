// Runs only against a new disposable in-memory PostgreSQL instance, never a project URL.
const {PGlite}=require(process.env.CYCLEBUD_PGLITE||'@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{const db=new PGlite(),a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
try{
 await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;`)
 await db.exec(fs.readFileSync('supabase/migrations/20261118000100_destination_suggestions.sql','utf8'))
 const as=async(role,id)=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
 const submit=async(owner,lat=-1,cat='Café')=>(await db.query('select public.submit_destination_suggestion($1,$2,$3,$4,$5,$6) id',[owner,'Test stop','Example',cat,lat,36])).rows[0].id
 await as('anon','');await assert.rejects(submit(a),/permission denied/i);await assert.rejects(db.exec('select * from cyclebud_review.destination_suggestions'),/permission denied/i)
 await as('authenticated',a);const first=await submit(a);assert.equal(await submit(a),first);await assert.rejects(submit(b),/account mismatch/i)
 await assert.rejects(submit(a,91),/constraint/i);await assert.rejects(submit(a,-1,'unknown'),/constraint/i)
 await assert.rejects(db.exec("update cyclebud_review.destination_suggestions set place_name='Changed'"),/permission denied/i)
 await assert.rejects(db.exec('delete from cyclebud_review.destination_suggestions'),/permission denied/i)
 await as('authenticated',b);assert.equal((await db.query('select * from cyclebud_review.destination_suggestions')).rows.length,0)
 await assert.rejects(db.query('insert into cyclebud_review.destination_suggestions(owner_id,place_name,county,category,lat,lng) values ($1,$2,$3,$4,$5,$6)',[a,'Other','Example','Café',1,2]),/row-level security/i)
 assert.notEqual(await submit(b),first);assert.equal((await db.query('select * from cyclebud_review.destination_suggestions')).rows.length,1)
 console.log('PASS migration, receipt replay, invalid input, account isolation, denied anonymous reads/submission, forgery and mutation')
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1})

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');

test('ClassGrove points refresh only matching seats for the bound owner and survive stale Skyclass saves', async () => {
  const db = new PGlite();
  const owner = '00000000-0000-0000-0000-000000000001';
  const other = '00000000-0000-0000-0000-000000000002';
  const school = 'abcdef01-0000-0000-0000-000000000001';
  const state = { classes: [{ id: 'cg-abcdef01-404', students: [
    { id: 'cg-abcdef01-404-1', name: 'Alice', points: 4, log: [{ d: 4 }] },
    { id: 'cg-abcdef01-404-2', name: 'Different name', points: 8 }
  ], posts: [{ text: 'Keep me' }] }] };
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema cron;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create table public.pp_school_state(school_id uuid primary key,data jsonb);
      create table public.sky_schools(owner uuid primary key,state jsonb,rev int,updated_at timestamptz);
      create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;`);
    await db.query('insert into auth.users values ($1,$2,now()),($3,$4,now())',[owner,'shafiphysika@gmail.com',other,'other@example.org']);
    await db.query('insert into pp_school_state values ($1,$2)',[school,{roster:{404:{names:['Alice','Bob']}},classes:{404:{pts:{1:17,2:22}}}}]);
    await db.query('insert into sky_schools values ($1,$2,1,now()),($3,$2,1,now())',[owner,state,other]);
    const sql = fs.readFileSync('supabase/classgrove-points-sync.sql','utf8');
    await db.exec(sql); await db.exec(sql);
    const rows = () => db.query('select * from sky_schools order by owner').then(r=>r.rows);
    let [a,b] = await rows();
    assert.deepEqual(a.state.classes[0].students.map(x=>x.points),[17,8]);
    assert.deepEqual(a.state.classes[0].students[0].log,[{d:4}]);
    assert.equal(a.state.classes[0].posts[0].text,'Keep me');
    assert.equal(b.state.classes[0].students[0].points,4);
    assert.equal(a.rev,2);
    await db.query('update sky_schools set state=$1 where owner=$2',[state,owner]);
    [a] = await rows(); assert.equal(a.state.classes[0].students[0].points,17);
    await db.exec("update pp_school_state set data=jsonb_set(data,'{classes,404,pts,1}','19'); select sky_sync_classgrove_points();");
    [a] = await rows(); assert.equal(a.state.classes[0].students[0].points,19);
    await db.exec('set role anon');
    await assert.rejects(db.exec('select sky_sync_classgrove_points()'),/permission denied/);
  } finally { await db.close(); }
});

test('shared awards are authorized, skip absent students, and retry and undo exactly once', async () => {
  const db = new PGlite();
  const owner = '00000000-0000-0000-0000-000000000001';
  const outsider = '00000000-0000-0000-0000-000000000002';
  const school = 'abcdef01-0000-0000-0000-000000000001';
  const classId = 'cg-abcdef01-404';
  const award = '00000000-0000-0000-0000-000000000010';
  const undo = '00000000-0000-0000-0000-000000000011';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema cron;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
      create table public.pp_admins(user_id uuid);
      create table public.pp_school_state(school_id uuid primary key,data jsonb,revision bigint default 0);
      create table public.sky_schools(owner uuid primary key,state jsonb,rev int,updated_at timestamptz);
      create function public.sky_can(uuid,text) returns boolean language sql as $$select $1=auth.uid()$$;
      create function public.pp_has_class(uuid,text) returns boolean language sql as $$select exists(select 1 from public.pp_admins where user_id=auth.uid())$$;
      create function public.pp_can_school(uuid,text) returns boolean language sql as $$select public.pp_has_class($1,$2)$$;
      create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;`);
    await db.query('insert into auth.users values ($1,$2,now()),($3,$4,now())',[owner,'shafiphysika@gmail.com',outsider,'other@example.org']);
    await db.query('insert into pp_admins values ($1)',[owner]);
    await db.query('insert into pp_school_state (school_id,data) values ($1,$2)',[school,{roster:{404:{names:['Alice','Bob']}},classes:{404:{pts:{1:4,2:8},absent:{2:true}}}}]);
    await db.query('insert into sky_schools values ($1,$2,1,now())',[owner,{classes:[{id:classId,students:[{id:classId+'-1',name:'Alice',points:4},{id:classId+'-2',name:'Bob',points:8}]}]}]);
    for (const f of ['classgrove-points-sync','shared-awards']) await db.exec(fs.readFileSync(`supabase/${f}.sql`,'utf8'));
    const setActor = async id => { await db.exec('reset role'); await db.query("select set_config('app.actor',$1,false)",[id]); await db.exec('set role authenticated'); };
    const submit = (id,skill,students=null,original=null) => db.query('select sky_award_shared($1,$2,$3,$4,$5,$6) result',[owner,classId,id,skill,students,original]).then(r=>r.rows[0].result);
    await setActor(outsider); await assert.rejects(submit(award,'everyone'),/CLASS_ACCESS_REQUIRED/);
    await setActor(owner);
    let result = await submit(award,'everyone');
    assert.deepEqual(result.balances,{[classId+'-1']:5});
    assert.equal((await submit(award,'everyone')).count,1);
    assert.deepEqual((await submit(undo,null,null,award)).balances,{[classId+'-1']:4});
    await assert.rejects(submit('00000000-0000-0000-0000-000000000012',null,null,award),/UNDO_UNAVAILABLE/);
    await db.exec('reset role');
    const row=(await db.query('select data,revision from pp_school_state')).rows[0];
    assert.deepEqual(row.data.classes['404'].pts,{1:4,2:8});
    assert.equal(row.revision,2);
    await db.exec('set role anon'); await assert.rejects(submit(award,'everyone'),/permission denied/);
  } finally { await db.close(); }
});

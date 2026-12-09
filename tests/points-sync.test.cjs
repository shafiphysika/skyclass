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

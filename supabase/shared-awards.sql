begin;

create table if not exists public.sky_shared_awards (
  id uuid primary key,
  actor uuid not null references auth.users(id),
  owner uuid not null references public.sky_schools(owner),
  class_id text not null,
  changes jsonb not null,
  created_at timestamptz not null default now(),
  undone boolean not null default false
);
alter table public.sky_shared_awards enable row level security;
revoke all on public.sky_shared_awards from public, anon, authenticated;

create or replace function public.sky_award_shared(p_owner uuid, p_class text, p_request uuid,
  p_skill text, p_students text[] default null, p_undo uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  classroom jsonb; source_id uuid; source_class text; matches integer;
  school_data jsonb; class_data jsonb; names jsonb; points jsonb; logs jsonb; history jsonb;
  previous public.sky_shared_awards; student jsonb; student_id text; student_name text;
  seat integer; amount integer; reason text; balance integer; change jsonb;
  changes jsonb := '{}'::jsonb; balances jsonb := '{}'::jsonb;
begin
  if actor_id is null or not public.sky_can(p_owner, p_class) then raise exception 'CLASS_ACCESS_REQUIRED'; end if;
  if p_request is null or cardinality(p_students) > 60 then raise exception 'INVALID_AWARD'; end if;
  select c into classroom from public.sky_schools s, jsonb_array_elements(s.state->'classes') c
    where s.owner = p_owner and c->>'id' = p_class
    and exists (select 1 from public.pp_admins a where a.user_id = p_owner);
  if classroom is null then raise exception 'CLASS_ACCESS_REQUIRED'; end if;
  select count(*), min(s.school_id::text)::uuid, min(k) into matches, source_id, source_class
  from public.pp_school_state s cross join lateral jsonb_object_keys(case when jsonb_typeof(s.data->'roster')='object' then s.data->'roster' else '{}'::jsonb end) k
  where left('cg-' || left(s.school_id::text, 8) || '-' || k, 33) = p_class;
  if matches <> 1 or not public.pp_has_class(source_id, source_class)
     or not public.pp_can_school(source_id, 'points') then raise exception 'POINTS_PERMISSION_REQUIRED'; end if;
  select data into school_data from public.pp_school_state where school_id = source_id for update;
  select * into previous from public.sky_shared_awards where id = p_request;
  if found then
    if previous.actor <> actor_id or previous.class_id <> p_class or previous.owner <> p_owner then raise exception 'INVALID_AWARD'; end if;
    return jsonb_build_object('id', p_request, 'count', (select count(*) from jsonb_object_keys(previous.changes)));
  end if;

  if p_undo is not null then
    select * into previous from public.sky_shared_awards where id = p_undo and actor = actor_id
      and owner = p_owner and class_id = p_class and not undone and created_at > now() - interval '1 day' for update;
    if not found then raise exception 'UNDO_UNAVAILABLE'; end if;
    reason := 'Undo Skyclass award';
  else
    select v.amount, v.reason into amount, reason from (values
      ('everyone',1,'Whole class'), ('help',1,'Helping others'), ('focus',1,'Great focus'),
      ('idea',2,'Bright idea'), ('kind',1,'Kindness'), ('work',2,'Hard work'), ('team',1,'Teamwork'),
      ('read',1,'Reading star'), ('home',1,'Homework done'), ('wheel',1,'Name wheel')
    ) v(id,amount,reason) where v.id = p_skill;
    if amount is null or (p_students is null and p_skill <> 'everyone') then raise exception 'INVALID_AWARD'; end if;
  end if;

  names := school_data->'roster'->source_class->'names';
  class_data := coalesce(school_data->'classes'->source_class, '{}'::jsonb);
  points := coalesce(class_data->'pts', '{}'::jsonb);
  logs := coalesce(class_data->'log', '{}'::jsonb);
  for student in select value from jsonb_array_elements(classroom->'students') loop
    student_id := student->>'id'; student_name := student->>'name';
    if p_undo is not null then
      change := previous.changes->student_id;
      if change is null then continue; end if;
      amount := -(change->>'amount')::integer;
      if change->>'name' is distinct from student_name or amount >= 0 then raise exception 'ROSTER_CHANGED'; end if;
    elsif p_students is not null and not (student_id = any(p_students)) then continue;
    end if;
    if left(student_id, length(p_class)+1) <> p_class || '-' or substring(student_id from length(p_class)+2) !~ '^[0-9]{1,2}$' then
      if p_students is not null or p_undo is not null then raise exception 'ROSTER_CHANGED'; end if;
      continue;
    end if;
    seat := substring(student_id from length(p_class)+2)::integer;
    if seat not between 1 and 60 or student_name is distinct from left(btrim(names->>(seat-1)),60) then raise exception 'ROSTER_CHANGED'; end if;
    if p_undo is null and coalesce(class_data->'absent'->seat::text,'false'::jsonb) = 'true'::jsonb then continue; end if;
    balance := coalesce((points->>seat::text)::integer, 0) + amount;
    if balance not between 0 and 1000000 then raise exception 'BALANCE_CHANGED'; end if;
    points := jsonb_set(points, array[seat::text], to_jsonb(balance));
    history := jsonb_build_array(jsonb_build_object('d',(now() at time zone 'Asia/Taipei')::date,
      'g',case when amount<0 then reason||' (−'||abs(amount)||')' else reason end,'p',greatest(0,amount),'s','Skyclass','r',null))
      || coalesce(logs->seat::text, '[]'::jsonb);
    logs := jsonb_set(logs, array[seat::text], coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(history) with ordinality a(v,n) where n <= 30),'[]'::jsonb));
    changes := changes || jsonb_build_object(student_id, jsonb_build_object('amount',amount,'name',student_name));
    balances := balances || jsonb_build_object(student_id, balance);
  end loop;
  if p_undo is not null and (select count(*) from jsonb_object_keys(changes)) <> (select count(*) from jsonb_object_keys(previous.changes)) then raise exception 'ROSTER_CHANGED'; end if;
  if changes = '{}'::jsonb then return jsonb_build_object('id',p_request,'count',0); end if;
  class_data := class_data || jsonb_build_object('pts',points,'log',logs);
  school_data := jsonb_set(school_data, '{classes}', coalesce(school_data->'classes','{}'::jsonb) || jsonb_build_object(source_class,class_data));
  update public.pp_school_state set data = school_data, revision = revision + 1 where school_id = source_id;
  insert into public.sky_shared_awards(id,actor,owner,class_id,changes,undone) values(p_request,actor_id,p_owner,p_class,changes,p_undo is not null);
  if p_undo is not null then update public.sky_shared_awards set undone = true where id = p_undo; end if;
  perform public.sky_sync_classgrove_points();
  return jsonb_build_object('id',p_request,'count',(select count(*) from jsonb_object_keys(changes)),'balances',balances);
end;
$$;
revoke all on function public.sky_award_shared(uuid,text,uuid,text,text[],uuid) from public, anon, authenticated;
grant execute on function public.sky_award_shared(uuid,text,uuid,text,text[],uuid) to authenticated;

commit;

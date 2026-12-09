begin;

-- Match only the verified installation owner’s original imports. A seat is
-- eligible only when its imported ID and name still agree with ClassGrove.
create or replace function public.sky_classgrove_points(p_owner uuid, p_state jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_set(p_state, '{classes}', coalesce((
    select jsonb_agg(case when src.school_id is null then c.value else
      jsonb_set(c.value, '{students}', coalesce((
        select jsonb_agg(case when seat.n between 1 and jsonb_array_length(src.names)
          and st.value->>'name' = left(btrim(src.names->>(seat.n - 1)), 60)
          then jsonb_set(st.value, '{points}', to_jsonb(greatest(0, least(1000000,
            case when src.points->>seat.n::text ~ '^-?[0-9]+(\.[0-9]+)?$'
              then round((src.points->>seat.n::text)::numeric) else 0 end))))
          else st.value end order by st.ord)
        from jsonb_array_elements(c.value->'students') with ordinality st(value, ord)
        cross join lateral (select case when st.value->>'id' ~ ('^' || src.safe_id || '-[0-9]{1,2}$')
          then split_part(st.value->>'id', '-', array_length(string_to_array(st.value->>'id', '-'), 1))::int end as n) seat
      ), '[]'::jsonb) || case when c.value->>'school' like 'Cram schools · Lollipop Children English School%' then coalesce((
        select jsonb_agg(jsonb_build_object('id',src.safe_id || '-' || n.seat,'name',left(btrim(n.name),60),
          'points',greatest(0,least(1000000,case when src.points->>n.seat::text ~ '^[0-9]+$' then (src.points->>n.seat::text)::numeric else 0 end)),
          'log','[]'::jsonb) order by n.seat)
        from jsonb_array_elements_text(src.names) with ordinality n(name,seat)
        where n.seat <= 60 and nullif(btrim(n.name),'') is not null and not exists (
          select 1 from jsonb_array_elements(c.value->'students') existing where existing->>'id' = src.safe_id || '-' || n.seat)
      ),'[]'::jsonb) else '[]'::jsonb end) end order by c.ord)
    from jsonb_array_elements(p_state->'classes') with ordinality c(value, ord)
    left join lateral (
      select ps.school_id, r.value->'names' names, ps.data->'classes'->r.key->'pts' points,
        left('cg-' || left(ps.school_id::text, 8) || '-' || r.key, 33) safe_id
      from public.pp_school_state ps cross join lateral jsonb_each(case when jsonb_typeof(ps.data->'roster') = 'object' then ps.data->'roster' else '{}'::jsonb end) r
      where exists(select 1 from auth.users u where u.id = p_owner and lower(u.email) = 'shafiphysika@gmail.com' and u.email_confirmed_at is not null)
        and r.key ~ '^[a-zA-Z0-9_-]+$' and jsonb_typeof(r.value->'names') = 'array'
        and c.value->>'id' = left('cg-' || left(ps.school_id::text, 8) || '-' || r.key, 33)
        and jsonb_typeof(c.value->'students') = 'array'
      order by ps.school_id, r.key limit 1
    ) src on true
  ), '[]'::jsonb)) where jsonb_typeof(p_state->'classes') = 'array'
  union all select p_state where jsonb_typeof(p_state->'classes') is distinct from 'array';
$$;

create or replace function public.sky_apply_classgrove_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.state := public.sky_classgrove_points(new.owner, new.state);
  return new;
end;
$$;
drop trigger if exists sky_apply_classgrove_points on public.sky_schools;
create trigger sky_apply_classgrove_points before insert or update of state on public.sky_schools
for each row execute function public.sky_apply_classgrove_points();

create or replace function public.sky_sync_classgrove_points() returns void
language sql security definer set search_path = '' as $$
  update public.sky_schools s set state = public.sky_classgrove_points(s.owner, s.state),
    rev = s.rev + 1, updated_at = now()
  where s.state is distinct from public.sky_classgrove_points(s.owner, s.state);
$$;
revoke all on function public.sky_classgrove_points(uuid,jsonb), public.sky_apply_classgrove_points(), public.sky_sync_classgrove_points() from public, anon, authenticated;
select public.sky_sync_classgrove_points();
select cron.schedule('skyclass-classgrove-points','* * * * *','select public.sky_sync_classgrove_points();');
commit;

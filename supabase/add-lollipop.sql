-- Provision the requested branch in ClassGrove and link its empty classes in Skyclass.
begin;
do $$
declare
  owner_id uuid;
  branch_id uuid;
  branch_name constant text := 'Lollipop Children English School — Tung Hsing Branch';
  class_key text;
  class_name text;
  linked_id text;
  sky_data jsonb;
  sky_classes jsonb;
begin
  select u.id into strict owner_id from auth.users u join public.pp_admins a on a.user_id=u.id
    where lower(u.email)='shafiphysika@gmail.com' and u.email_confirmed_at is not null;
  select state into strict sky_data from public.sky_schools where owner=owner_id for update;
  select id into branch_id from public.pp_schools where name=branch_name;
  if branch_id is null then
    insert into public.pp_schools(name) values(branch_name) returning id into branch_id;
  end if;
  insert into public.pp_school_state(school_id, data) values(branch_id,
    '{"roster":{"Starter-1-D":{"names":[],"teacher":""},"Movers-D":{"names":[],"teacher":""}},"classes":{},"portal":{}}')
    on conflict(school_id) do nothing;

  sky_classes := coalesce(sky_data->'classes','[]'::jsonb);
  for class_key,class_name in select * from (values ('Starter-1-D','Starter 1 D'),('Movers-D','Movers D')) x(key,label) loop
    linked_id := 'cg-' || left(branch_id::text,8) || '-' || class_key;
    if not exists(select 1 from jsonb_array_elements(sky_classes) c where c->>'id'=linked_id) then
      sky_classes := sky_classes || jsonb_build_array(jsonb_build_object('id',linked_id,'name','Lollipop · '||class_name,
        'students','[]'::jsonb,'school','Cram schools · '||branch_name,
        'map','https://maps.app.goo.gl/CWvoosCA3zxi8R4U9?g_st=il'));
    end if;
  end loop;
  -- Preserve all existing classes, selections, and classroom data.
  update public.sky_schools set state=jsonb_set(sky_data,'{classes}',sky_classes),rev=rev+1,updated_at=now()
    where owner=owner_id and sky_data->'classes' is distinct from sky_classes;
end $$;
commit;

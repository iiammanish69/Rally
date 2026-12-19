-- Import a device snapshot into a newly created private club in one transaction.
create table public.rally_device_imports (
  person uuid not null references auth.users,
  source uuid not null,
  club uuid not null references public.workspaces,
  primary key(person,source)
);
alter table public.rally_device_imports enable row level security;
revoke all on public.rally_device_imports from public,anon,authenticated;
create function public.rally_import_device(snapshot jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  actor uuid:=auth.uid(); source_id uuid:=(snapshot->>'id')::uuid;
  target uuid; row_data jsonb; side_a jsonb; side_b jsonb;
begin
  if actor is null or source_id is null then raise exception 'Account and source club required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||source_id::text,0));
  select club into target from public.rally_device_imports where person=actor and source=source_id;
  if found then return target; end if;
  target:=(public.rally('create',null,jsonb_build_object('name',snapshot->>'name'))#>>'{}')::uuid;
  perform public.rally('settings',target,jsonb_build_object('name',snapshot->>'name','timezone',snapshot->>'timezone','public',false));
  for row_data in select value from jsonb_array_elements(snapshot->'players') loop
    if exists(select from public.players where id=(row_data->>'id')::uuid) then raise exception 'A player from this backup has already been imported';end if;
    perform public.rally('player',target,row_data||'{"archived":false,"members":[]}'::jsonb);
  end loop;
  for row_data in select value from jsonb_array_elements(snapshot->'teams') loop
    if exists(select from public.teams where id=(row_data->>'id')::uuid) then raise exception 'A team from this backup has already been imported';end if;
    perform public.rally('team',target,(row_data-'roster')||'{"archived":false}'::jsonb);
  end loop;
  for row_data in select value from jsonb_array_elements(snapshot->'matches') loop
    select coalesce(jsonb_agg(p->'player') filter(where p->>'side'='a'),'[]'),coalesce(jsonb_agg(p->'player') filter(where p->>'side'='b'),'[]') into side_a,side_b from jsonb_array_elements(row_data->'people') p;
    perform public.rally('save',target,(row_data-'updated_at')||jsonb_build_object('mutation',gen_random_uuid(),'pa',side_a,'pb',side_b));
    update public.matches set an=row_data->>'an',bn=row_data->>'bn',created_at=(row_data->>'created_at')::timestamptz where workspace=target and id=(row_data->>'id')::uuid;
    update public.match_participants mp set name=p->>'name' from jsonb_array_elements(row_data->'people') p where mp.workspace=target and mp.match=(row_data->>'id')::uuid and mp.player=(p->>'player')::uuid;
  end loop;
  update public.players t set archived=(p->>'archived')::boolean,created_at=(p->>'created_at')::timestamptz from jsonb_array_elements(snapshot->'players') p where t.workspace=target and t.id=(p->>'id')::uuid;
  update public.teams t set archived=(p->>'archived')::boolean,created_at=(p->>'created_at')::timestamptz from jsonb_array_elements(snapshot->'teams') p where t.workspace=target and t.id=(p->>'id')::uuid;
  insert into public.rally_device_imports values(actor,source_id,target);
  return target;
end $$;
revoke all on function public.rally_import_device(jsonb) from public,anon;
grant execute on function public.rally_import_device(jsonb) to authenticated;

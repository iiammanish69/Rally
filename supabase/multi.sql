-- Additive release. Roll back the client to version 5 first; disable the new
-- Edge endpoint and revoke rally_feed access. Keep all three tables intact.
begin;
create table public.rally_games(
 id uuid primary key, workspace uuid not null references public.workspaces,
 config jsonb not null check(jsonb_typeof(config)='object'),revision integer not null default 1,
 creator uuid not null references public.profiles,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index rally_games_club on public.rally_games(workspace);
create table public.rally_results(
 id uuid primary key,workspace uuid not null references public.workspaces,
 played timestamptz not null, body jsonb not null check(jsonb_typeof(body)='object'),
 creator uuid not null references public.profiles,revision integer not null default 1,
 archived boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index rally_results_club on public.rally_results(workspace,played desc) where not archived;
create table public.rally_changes(
 mutation uuid primary key,workspace uuid not null references public.workspaces,actor uuid not null references public.profiles,
 object_id uuid not null,action text not null,snapshot jsonb not null,created_at timestamptz not null default now()
);
alter table public.rally_games enable row level security;
alter table public.rally_results enable row level security;
alter table public.rally_changes enable row level security;
revoke all on public.rally_games,public.rally_results,public.rally_changes from public,anon,authenticated;

create function public.rally_feed(op text,w uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare club jsonb;
begin
 if op is null or op not in ('read','public') then raise exception 'Access denied';end if;
 club:=public.rally(op,w,p);
 w:=(club->>'id')::uuid;
 return club||jsonb_build_object(
 'customs',coalesce((select jsonb_agg(config order by created_at) from public.rally_games where workspace=w),'[]'),
 'results',coalesce((select jsonb_agg(body||jsonb_build_object('id',id,'revision',revision,'played',played,'creator',case when op='read' then creator end,'created_at',created_at,'updated_at',updated_at) order by played desc,created_at desc) from public.rally_results where workspace=w and not archived),'[]'));
end$$;
revoke all on function public.rally_feed(text,uuid,jsonb) from public;
grant execute on function public.rally_feed(text,uuid,jsonb) to anon,authenticated;

-- Only the validated server endpoint can supply actor, sheet and outcome.
create function public.rally_write(actor uuid,w uuid,op text,p jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare k uuid:=(p->>'id')::uuid; mut uuid:=(p->>'mutation')::uuid; rev int:=(p->>'revision')::int;
 access_role text;old public.rally_results;custom jsonb:=nullif(p->'custom','null');cur jsonb;
 sheet jsonb:=p->'sheet'; side jsonb; sid uuid; prior jsonb; nm text;names jsonb; roster jsonb;
 sides jsonb:='[]';data jsonb; pid uuid;pn text; member_ids uuid[]:='{}';
begin
 perform 1 from public.workspaces where id=w for update;
 select role into access_role from public.workspace_members where workspace=w and person=actor;
 if access_role is null or access_role not in ('owner','admin','editor') or (op='custom' and access_role='editor') then raise exception 'Access denied';end if;
 if exists(select from public.rally_changes q where q.mutation=mut and q.actor=rally_write.actor and q.workspace=w and object_id=k and action=op) then return k;end if;
 if rev is null or rev<0 or k is null or mut is null then raise exception 'Missing revision or ID';end if;
 if op='custom' then
  data:=custom||jsonb_build_object('revision',rev+1);
  if rev=0 then
   insert into public.rally_games(id,workspace,config,creator) values(k,w,data,actor);
  else
   update public.rally_games set config=data,revision=rev+1,updated_at=clock_timestamp() where id=k and workspace=w and revision=rev;
   if not found then raise exception 'Game changed. Reopen it.';end if;
  end if;
 elsif op in ('saveSport','archiveSport') then
  select * into old from public.rally_results where workspace=w and id=k;
  if rev<>coalesce(old.revision,0) or old.archived or (op='archiveSport' and old.id is null) then raise exception 'Result changed. Reopen it.';end if;
  if op='archiveSport' then
   update public.rally_results set archived=true,revision=rev+1,updated_at=clock_timestamp() where id=k and workspace=w;
   data:=old.body;
  else
   if old.id is not null then
    if old.body#>>'{sheet,sport}' is distinct from sheet->>'sport' or custom is distinct from nullif(old.body->'custom','null') then raise exception 'Rules changed';end if;
   elsif custom is not null then
    select config into cur from public.rally_games where workspace=w and id=(sheet->>'sport')::uuid;
    if custom is distinct from cur or (cur->>'archived')::boolean then raise exception 'Game changed. Reload its rules.';end if;
   end if;
   if exists(select from public.matches where id=k) then raise exception 'Existing badminton result';end if;
   for side in select value from jsonb_array_elements(sheet->'entries') loop
    sid:=(side->>'id')::uuid;
    select value into prior from jsonb_array_elements(old.body->'sides') where value->>'id'=sid::text;
    names:='[]';roster:='[]';
    if sheet->>'mode'='Teams' then
     select name into nm from public.teams where workspace=w and id=sid and (not archived or prior is not null);
     select coalesce(jsonb_agg(jsonb_build_object('id',pl.id,'name',pl.name) order by pl.name),'[]') into roster
      from public.team_members t join public.players pl on pl.id=t.player where t.workspace=w and t.team=sid;
    else
     select name into nm from public.players where workspace=w and id=sid and (not archived or prior is not null);
    end if;
    if nm is null then raise exception 'Choose an active participant in this club';end if;
    nm:=coalesce(prior->>'name',nm);
    for pid in select value::uuid from jsonb_array_elements_text(case when sheet->>'mode'='Teams' then side->'roster' else jsonb_build_array(sid) end) loop
     select value->>'name' into pn from jsonb_array_elements(prior->'players') where value->>'id'=pid::text;
     if pn is null then select name into pn from public.players where workspace=w and id=pid and not archived;end if;
     if pn is null or pid=any(member_ids) then raise exception 'Unknown or duplicate player';end if;
     member_ids:=array_append(member_ids,pid);
     names:=names||jsonb_build_object('id',pid,'name',pn);
    end loop;
    if sides @> jsonb_build_array(jsonb_build_object('id',sid)) then raise exception 'Duplicate competitor';end if;
    sides:=sides||jsonb_build_object('id',sid,'name',nm,'players',names,'roster',coalesce(prior->'roster',roster));
   end loop;
   data:=jsonb_build_object('sheet',sheet,'custom',custom,'outcome',p->'outcome','sides',sides,'duration',(p->>'duration')::int,'notes',p->>'notes','court',p->>'court');
   if rev=0 then
    insert into public.rally_results(id,workspace,played,body,creator) values(k,w,(p->>'played')::timestamptz,data,actor);
   else
    update public.rally_results set played=(p->>'played')::timestamptz,body=data,revision=rev+1,updated_at=clock_timestamp() where workspace=w and id=k;
   end if;
  end if;
 else raise exception 'Invalid operation';end if;
 insert into public.rally_changes(mutation,workspace,actor,object_id,action,snapshot) values(mut,w,actor,k,op,data);
 insert into public.audit_logs(workspace,actor,action,object_id) values(w,actor,op,k);
 update public.workspaces set name=name where id=w;
 return k;
end$$;
revoke all on function public.rally_write(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.rally_write(uuid,uuid,text,jsonb) to service_role;
commit;

begin;
create table profiles(id uuid primary key references auth.users, email text);
create table workspaces(id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 80), timezone text not null default 'Asia/Kolkata', share uuid unique);
create table workspace_members(id uuid primary key default gen_random_uuid(),workspace uuid not null references workspaces,person uuid not null references profiles,role text not null check(role in ('owner','admin','editor','viewer')),unique(workspace,person));
create index by_person on workspace_members(person);
create table invitations(id uuid primary key default gen_random_uuid(),workspace uuid not null references workspaces, role text not null check(role in ('viewer','editor','admin')),expires timestamptz default now()+interval '7 days');
create table teams(id uuid primary key,workspace uuid not null references workspaces,name text not null check(length(trim(name)) between 1 and 80),color text,initials text,archived boolean not null default false,unique(workspace,id));
create table players(id uuid primary key,workspace uuid not null references workspaces,name text not null check(length(trim(name)) between 1 and 80),photo text,archived boolean not null default false,unique(workspace,id));
create table team_members(id uuid primary key default gen_random_uuid(), workspace uuid not null,team uuid not null,player uuid not null,foreign key(workspace,team) references teams(workspace,id),foreign key(workspace,player) references players(workspace,id),unique(team,player));
create table matches(id uuid primary key, workspace uuid not null references workspaces,a uuid not null,b uuid not null,an text not null,bn text not null,
played timestamptz not null,format text not null check(format in ('Singles','Doubles','Casual')),standard boolean not null,best boolean not null,court text,notes text,duration int check(duration>=0),creator uuid not null references profiles,
winner uuid not null,loser uuid not null,margin int not null check(margin>0),archived boolean not null default false,
foreign key(workspace,a) references teams(workspace,id),foreign key(workspace,b) references teams(workspace,id),check(a<>b),check((winner=a and loser=b) or (winner=b and loser=a)),unique(workspace,id));
create index timeline on matches(workspace,played desc);
create table match_games(id uuid primary key default gen_random_uuid(),match uuid not null references matches,n int not null,x int not null check(x between 0 and 999),y int not null check(y between 0 and 999),unique(match,n),check(x<>y));
create table match_participants(id uuid primary key default gen_random_uuid(), workspace uuid not null, match uuid not null, player uuid not null,side text not null check(side in ('a','b')),name text not null,foreign key(workspace,match) references matches(workspace,id),foreign key(workspace,player) references players(workspace,id),unique(match,player));
create index participation on match_participants(player);
create table match_events(id uuid primary key default gen_random_uuid(),match uuid not null references matches,actor uuid references profiles,event text,details jsonb);
create index events_by_match on match_events(match);
create table audit_logs(id uuid primary key default gen_random_uuid(),workspace uuid references workspaces,actor uuid references profiles,action text,object_id uuid);
create function stamp() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=clock_timestamp();return new;end$$;
do $$declare t text;begin
foreach t in array array['profiles','workspaces','workspace_members','invitations','teams','players','team_members','matches','match_games','match_participants','match_events','audit_logs'] loop
execute format('alter table %I add created_at timestamptz not null default now(),add updated_at timestamptz not null default now(), enable row level security',t);
execute format('create trigger stamp before update on %I for each row execute function stamp()',t);
execute format('revoke all on %I from anon,authenticated,public',t);
end loop;end$$;
create policy own_membership on workspace_members for select to authenticated using(person=auth.uid());
create policy own_workspace on workspaces for select to authenticated using(exists(select from workspace_members where workspace=workspaces.id and person=auth.uid()));
grant select on workspace_members,workspaces to authenticated;
do $$begin if exists(select from pg_publication where pubname='supabase_realtime') then alter publication supabase_realtime add table workspaces;end if;end$$;

-- The only application API. All writes lock the club and check current membership.
create or replace function rally(op text,w uuid default null,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare u uuid:=auth.uid(); r text; admin boolean; k uuid:=(p->>'id')::uuid; inv invitations; oldm matches; ta teams;tb teams;g jsonb;i int:=0; x int;y int;hi int;lo int;wx int:=0;wy int:=0;goal int;sidekey text;pid uuid;pn text;snap jsonb;club workspaces;
begin
if op='public' then
 select id into w from workspaces where share=k;
 if w is null then raise exception 'Public link disabled';end if;
 r:='viewer';
else
 if u is null then raise exception 'Sign in required';end if;
 if op='clubs' then return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name)) from workspaces c join workspace_members m on c.id=m.workspace where person=u),'[]');end if;
 if op in ('create','join') then
 insert into profiles(id,email) select id,email from auth.users where id=u on conflict(id) do update set email=excluded.email;
 if op='create' then
 insert into workspaces(name) values(p->>'name') returning id into w;
 insert into workspace_members(workspace,person,role) values(w,u,'owner');
 else
 select * into inv from invitations where id=k and expires>now() for update;
 if not found then raise exception 'Invitation expired or revoked';end if;
 w:=inv.workspace;
 insert into workspace_members(workspace,person,role) values(w,u,inv.role) on conflict do nothing;
 end if;
 else
 if op<>'read' then perform from workspaces where id=w for update;end if;
 select role into r from workspace_members where workspace=w and person=u;
 if r is null then raise exception 'Access denied';end if;
 end if;
end if;
admin:=coalesce(r in ('owner','admin'),false);
if op in ('read','public') then
 select * into club from workspaces where id=w;
 return jsonb_build_object('id',w,'role',r,'name',club.name,'timezone',club.timezone,'share',club.share,
 'members',case when admin then (select jsonb_agg(jsonb_build_object('id',m.id,'email',f.email,'role',m.role)) from workspace_members m join profiles f on person=f.id where m.workspace=w) end,
 'links',case when admin then (select jsonb_agg(to_jsonb(l)) from invitations l where workspace=w and expires>now()) end,
 'teams',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('members',coalesce((select jsonb_agg(player) from team_members where team=t.id),'[]')) order by t.created_at) from teams t where workspace=w),'[]'),
 'players',coalesce((select jsonb_agg(to_jsonb(z) order by z.name) from players z where workspace=w),'[]'),
 'matches',coalesce((select jsonb_agg((to_jsonb(m)-'creator')||jsonb_build_object('creator',case when op='read' then m.creator end,'games',(select jsonb_agg(jsonb_build_array(x1.x,x1.y) order by n) from match_games x1 where match=m.id),'people',coalesce((select jsonb_agg(jsonb_build_object('player',player,'name',name,'side',side)) from match_participants where match=m.id),'[]')) order by played desc,created_at desc) from matches m where workspace=w and not archived),'[]'));
elsif op in ('create','join') then null;
elsif op in ('save','archive') and r in ('owner','admin','editor') then
 select * into oldm from matches where workspace=w and id=k;
 if found and op='save' and exists(select from match_events e where e.match=k and e.actor=u and e.details->>'mutation'=p->>'mutation') then return to_jsonb(k);end if;
 if oldm.id is null and p->>'updated_at' is not null then raise exception 'Missing original'; end if;
 if oldm.id is not null and (oldm.archived or oldm.updated_at is distinct from (p->>'updated_at')::timestamptz) then raise exception 'Match changed. Reopen it before editing.';end if;
 if op='archive' then
 update matches set archived=true where id=k and workspace=w;
 if not found then raise exception 'Unknown result';end if;
 else
 select * into ta from teams where workspace=w and id=(p->>'a')::uuid and (not archived or id in(oldm.a,oldm.b));
 select * into tb from teams where workspace=w and id=(p->>'b')::uuid and (not archived or id in(oldm.a,oldm.b));
 if ta.id is null or tb.id is null or ta.id=tb.id then raise exception 'Select two different teams';end if;
 goal:=case when (p->>'best')::boolean then 2 else 1 end;
 for g in select value from jsonb_array_elements(p->'games') loop
 if wx=goal or wy=goal then raise exception 'Extra game';end if;
 i:=i+1;x:=(g->>0)::int;y:=(g->>1)::int;hi:=greatest(x,y);lo:=least(x,y);
 if x=y or ((p->>'standard')::boolean and not ((hi=21 and lo<=19) or (hi between 22 and 30 and hi-lo=2) or (hi=30 and lo=29))) then raise exception 'Invalid game score';end if;
 if x>y then wx:=wx+1;else wy:=wy+1;end if;
 end loop;
 if greatest(wx,wy)<>goal then raise exception 'Incomplete match';end if;
 select jsonb_object_agg(player,name) into snap from match_participants where match=k;
 insert into matches(id,workspace,a,b,an,bn,played,format,standard,best,court,notes,duration,creator,winner,loser,margin)
 values(k,w,ta.id,tb.id,case ta.id when oldm.a then oldm.an when oldm.b then oldm.bn else ta.name end,case tb.id when oldm.b then oldm.bn when oldm.a then oldm.an else tb.name end,(p->>'played')::timestamptz,p->>'format',(p->>'standard')::boolean,(p->>'best')::boolean,p->>'court',p->>'notes',(p->>'duration')::int,u,case when wx>wy then ta.id else tb.id end,case when wx>wy then tb.id else ta.id end,case when goal=2 then abs(wx-wy) else abs(x-y) end)
 on conflict(id) do update set (a,b,an,bn,played,format,standard,best,court,notes,duration,winner,loser,margin)=(excluded.a,excluded.b,excluded.an,excluded.bn,excluded.played,excluded.format,excluded.standard,excluded.best,excluded.court,excluded.notes,excluded.duration,excluded.winner,excluded.loser,excluded.margin) where matches.workspace=w;
 if not found then raise exception 'Invalid ID';end if;
 delete from match_games where match=k;
 insert into match_games(match,n,x,y) select k,ordinality,(value->>0)::int,(value->>1)::int from jsonb_array_elements(p->'games') with ordinality;
 delete from match_participants where match=k;
 foreach sidekey in array array['a','b'] loop
 if jsonb_array_length(p->('p'||sidekey)) > (case p->>'format' when 'Singles' then 1 when 'Doubles' then 2 else 1000 end) then raise exception 'Too many participants';end if;
 for pid in select value::uuid from jsonb_array_elements_text(p->('p'||sidekey)) loop
 select coalesce(snap->>pid::text,name) into pn from players where workspace=w and id=pid and (not archived or snap ? pid::text);
 insert into match_participants(workspace,match,player,side,name) values(w,k,pid,sidekey,pn);
 end loop;end loop;
 end if;
 insert into match_events(match,actor,event,details) values(k,u,op,p);
elsif not admin then raise exception 'Access denied';
elsif op='team' then
 insert into teams(id,workspace,name,color,initials,archived) values(k,w,p->>'name',p->>'color',p->>'initials',coalesce((p->>'archived')::boolean,false))
 on conflict(id) do update set (name,color,initials,archived)=(excluded.name,excluded.color,excluded.initials,excluded.archived) where teams.workspace=w;
 if not found then raise exception 'Invalid team';end if;
 for g in select value from jsonb_array_elements(p->'roster') loop
 pid:=(g->>'id')::uuid;
 if (g->>'fresh')::boolean then
 insert into players(id,workspace,name) values(pid,w,trim(g->>'name'));
 p:=jsonb_set(p,'{members}',coalesce(p->'members','[]')||to_jsonb(pid));
 else
 if not (p->'members' ? pid::text) then raise exception 'Player must belong to roster';end if;
 update players set name=trim(g->>'name') where workspace=w and id=pid;
 if not found then raise exception 'Unknown player';end if;
 end if;
 end loop;
 delete from team_members where team=k;
 insert into team_members(workspace,team,player) select w,k,value::uuid from jsonb_array_elements_text(p->'members');
elsif op='player' then
 insert into players(id,workspace,name,photo,archived) values(k,w,p->>'name',p->>'photo',coalesce((p->>'archived')::boolean,false))
 on conflict(id) do update set (name,photo,archived)=(excluded.name,excluded.photo,excluded.archived) where players.workspace=w;
 if not found then raise exception 'Invalid player';end if;
 delete from team_members where player=k;
 insert into team_members(workspace,team,player) select w,value::uuid,k from jsonb_array_elements_text(p->'members');
elsif op='settings' then
 perform now() at time zone (p->>'timezone');
 update workspaces set name=p->>'name',timezone=p->>'timezone',share=case when (p->>'public')::boolean then coalesce(share,gen_random_uuid()) end where id=w;
elsif op='invite' then
 insert into invitations(workspace,role) values(w,p->>'role') returning id into k;
elsif op='revoke' then delete from invitations where workspace=w and id=k;
elsif op='role' then
 if p->>'role'='remove' then delete from workspace_members where workspace=w and id=k and role<>'owner';
 elsif p->>'role' in ('admin','editor','viewer') then update workspace_members set role=p->>'role' where workspace=w and id=k and role<>'owner';end if;
else raise exception 'Invalid operation'; end if;
insert into audit_logs(workspace,actor,action,object_id) values(w,u,op,k);
update workspaces set name=name where id=w;
return to_jsonb(case when op in ('create','join') then w else k end);
end$$;
revoke all on function rally(text,uuid,jsonb) from public;
grant execute on function rally(text,uuid,jsonb) to authenticated,anon;
commit;

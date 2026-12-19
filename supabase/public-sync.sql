-- Signed-in members continue to use the existing RLS-protected workspace
-- UPDATE subscription. Shared links receive a data-free invalidation only.
begin;
create function public.rally_refresh_shared() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- Use the previous link so disabling sharing clears open viewers immediately.
 if old.share is not null then
  perform realtime.send('{}'::jsonb, 'refresh',
    'rally-public:' || encode(sha256(convert_to('rally-public:' || old.share::text, 'UTF8')), 'hex'), false);
 end if;
 return new;
exception when others then
 -- A Realtime outage must never abort a match. Read-only clients also poll.
 raise warning 'RALLY shared refresh unavailable (SQLSTATE %)', SQLSTATE;
 return new;
end$$;
revoke all on function public.rally_refresh_shared() from public, anon, authenticated;
create trigger rally_refresh_shared after update on public.workspaces
for each row when (old.share is not null) execute function public.rally_refresh_shared();
commit;

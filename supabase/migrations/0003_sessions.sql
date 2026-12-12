-- Ticket 04: Sessions und Kopplung von Start- und Zielgeraet
-- Im Supabase SQL Editor ausfuehren, nach 0002_groups.sql.

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  distance numeric(6, 1) not null check (distance > 0),
  sync_code text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index sessions_group on public.sessions (group_id, created_at desc);
create index sessions_open_code on public.sessions (sync_code) where status = 'open';

alter table public.sessions enable row level security;
create policy "Mitglieder sehen Sessions" on public.sessions
  for select to authenticated using (public.is_group_member(group_id));
revoke insert, update, delete on public.sessions from anon, authenticated;

-- Startgeraet legt eine Session an und bekommt einen 4-stelligen Sync-Code
create function public.create_session(gid uuid, dist numeric) returns public.sessions
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.sessions;
  code text;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  -- Alte offene Sessions nach 12 Stunden schliessen, damit Codes frei werden
  update public.sessions set status = 'closed' where status = 'open' and created_at < now() - interval '12 hours';
  for i in 1..50 loop
    code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.sessions where status = 'open' and sync_code = code);
    code := null;
  end loop;
  if code is null then raise exception 'no_free_code'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code)
    values (gid, auth.uid(), dist, code) returning * into s;
  return s;
end $$;

-- Zielgeraet sucht die Session zum Code (nur in eigenen Gruppen)
create function public.find_session(code text) returns public.sessions
language plpgsql stable security definer set search_path = '' as $$
declare s public.sessions;
begin
  select * into s from public.sessions
    where sync_code = regexp_replace(code, '\D', '', 'g') and status = 'open'
      and created_at > now() - interval '12 hours'
    order by created_at desc limit 1;
  if not found or not public.is_group_member(s.group_id) then raise exception 'sync_code_invalid'; end if;
  return s;
end $$;

create function public.close_session(sid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.sessions set status = 'closed'
    where id = sid and public.is_group_member(group_id);
end $$;

revoke execute on function public.create_session(uuid, numeric), public.find_session(text), public.close_session(uuid) from public, anon;
grant execute on function public.create_session(uuid, numeric), public.find_session(text), public.close_session(uuid) to authenticated;

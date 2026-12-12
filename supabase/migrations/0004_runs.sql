-- Ticket 07 und 08: Laeufe speichern, Wetter und Ort an der Session
-- Im Supabase SQL Editor ausfuehren, nach 0003_sessions.sql.

alter table public.sessions
  add column place text,
  add column lat double precision,
  add column lon double precision,
  add column weather jsonb;

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  time numeric(6, 2) not null check (time > 0 and time < 1000),
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index runs_session on public.runs (session_id);
create index runs_user on public.runs (user_id);

alter table public.runs enable row level security;
create policy "Mitglieder sehen Laeufe" on public.runs
  for select to authenticated using (
    exists (select 1 from public.sessions s where s.id = session_id and public.is_group_member(s.group_id))
  );
revoke insert, update, delete on public.runs from anon, authenticated;

-- Zugewiesene Zeiten speichern: items = [{"user_id": "...", "time": 7.92}, ...]
create function public.save_runs(sid uuid, items jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  gid uuid;
  it jsonb;
  n integer := 0;
begin
  select group_id into gid from public.sessions where id = sid;
  if gid is null or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.group_members where group_id = gid and user_id = (it->>'user_id')::uuid) then
      raise exception 'runner_not_in_group';
    end if;
    if (it->>'time')::numeric <= 0 or (it->>'time')::numeric >= 1000 then raise exception 'runs_invalid'; end if;
    insert into public.runs (session_id, user_id, time, recorded_by)
      values (sid, (it->>'user_id')::uuid, round((it->>'time')::numeric, 2), auth.uid());
    n := n + 1;
  end loop;
  return n;
end $$;

-- Ort und Wetter zur Session (vom Startgeraet)
create function public.set_session_weather(sid uuid, place_name text, la double precision, lo double precision, w jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.sessions
    set place = left(place_name, 80), lat = la, lon = lo, weather = w
    where id = sid and public.is_group_member(group_id);
end $$;

revoke execute on function public.save_runs(uuid, jsonb), public.set_session_weather(uuid, text, double precision, double precision, jsonb) from public, anon;
grant execute on function public.save_runs(uuid, jsonb), public.set_session_weather(uuid, text, double precision, double precision, jsonb) to authenticated;

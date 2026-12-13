-- Ticket 14 und 16: Session mit Strecke, Wind laengs der Bahn und Boden; Offline-Sessions in einem Schritt hochladen
-- Im Supabase SQL Editor ausfuehren, nach 0008_tracks.sql.
-- Ticket 15 (windbereinigte Zeit) braucht keine SQL, die Schaetzung rechnet die App.

alter table public.sessions
  add column track_id uuid references public.tracks (id) on delete set null,
  -- Windanteil in Laufrichtung in m/s: plus = Rueckenwind, minus = Gegenwind
  add column wind_along numeric(4, 1),
  add column ground text check (ground in ('dry', 'damp', 'wet', 'frost')),
  -- Kennung einer offline aufgenommenen Session, damit sie nie doppelt hochgeladen wird
  add column offline_id uuid unique;

alter table public.runs add column offline_batch uuid;
create index runs_offline_batch on public.runs (offline_batch) where offline_batch is not null;

-- Wind laengs der Bahn aus dem Wetter (wind in km/h, windDir = woher der Wind kommt) und der Laufrichtung der Strecke
create function public.wind_along(w jsonb, tid uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare b numeric; v double precision; d double precision;
begin
  if w is null or tid is null then return null; end if;
  select bearing into b from public.tracks where id = tid;
  begin
    v := (w->>'wind')::double precision;
    d := (w->>'windDir')::double precision;
  exception when others then return null;
  end;
  if b is null or v is null or d is null then return null; end if;
  return round((-(v / 3.6) * cos(radians(d - b::double precision)))::numeric, 1);
end $$;

-- Strecke pruefen: muss zur Gruppe gehoeren
create function public.track_of_group(tid uuid, gid uuid) returns public.tracks
language plpgsql stable security definer set search_path = '' as $$
declare t public.tracks;
begin
  if tid is null then return null; end if;
  select * into t from public.tracks where id = tid and group_id = gid;
  if not found then raise exception 'track_invalid'; end if;
  return t;
end $$;

create function public.ground_check(g text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if g is null or g = '' then return null; end if;
  if g not in ('dry', 'damp', 'wet', 'frost') then raise exception 'ground_invalid'; end if;
  return g;
end $$;

-- create_session: optional mit Strecke, dann kommt die Distanz von der Strecke
drop function public.create_session(uuid, numeric);
create function public.create_session(gid uuid, dist numeric, tid uuid default null) returns public.sessions
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.sessions;
  t public.tracks;
  code text;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  t := public.track_of_group(tid, gid);
  if t.id is not null then dist := t.distance; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  update public.sessions set status = 'closed' where status = 'open' and created_at < now() - interval '12 hours';
  for i in 1..50 loop
    code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.sessions where status = 'open' and sync_code = code);
    code := null;
  end loop;
  if code is null then raise exception 'no_free_code'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code, track_id)
    values (gid, auth.uid(), dist, code, t.id) returning * into s;
  return s;
end $$;

-- Ort, Wetter und Boden zur Session. Den Wind laengs der Bahn rechnet der Server aus Wetter und Strecke.
-- Aendern darf, wer die Session angelegt hat, wer darin Zeiten gespeichert hat, und Admins (wie bei Zeiten).
drop function public.set_session_weather(uuid, text, double precision, double precision, jsonb);
create function public.set_session_weather(sid uuid, place_name text, la double precision, lo double precision, w jsonb,
  gr text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare g text;
begin
  if not public.can_edit_session(sid) then raise exception 'not_allowed'; end if;
  g := public.ground_check(gr);
  if w is not null and jsonb_typeof(w) <> 'object' then raise exception 'weather_invalid'; end if;
  update public.sessions
    set place = nullif(left(btrim(coalesce(place_name, '')), 80), ''), lat = la, lon = lo, weather = w,
        ground = g, wind_along = public.wind_along(w, track_id)
    where id = sid;
end $$;

-- Nachgetragene Session: optional mit Strecke
drop function public.add_past_session(uuid, numeric, timestamptz, text);
create function public.add_past_session(gid uuid, dist numeric, at timestamptz, place_name text, tid uuid default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid; t public.tracks;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  t := public.track_of_group(tid, gid);
  if t.id is not null then dist := t.distance; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code, status, created_at, place, manual, track_id)
    values (gid, auth.uid(), dist, '----', 'closed', at, nullif(left(btrim(coalesce(place_name, '')), 80), ''), true, t.id)
    returning id into sid;
  return sid;
end $$;

-- Ticket 16: offline aufgenommene Session samt Zeiten in einem Schritt hochladen.
-- oid = Kennung der Session, bid = Kennung dieses Pakets Zeiten. Ein zweiter Upload desselben Pakets aendert nichts.
-- items wie bei save_runs: [{"user_id": "...", "time": 7.92, "shoe_kind": "spikes", "shoe_id": null}, ...]
create function public.upload_offline_session(oid uuid, bid uuid, gid uuid, dist numeric, at timestamptz,
  tid uuid, place_name text, la double precision, lo double precision, w jsonb, gr text, items jsonb) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  sid uuid; owner uuid; t public.tracks; g text;
  it jsonb; sk text; si uuid; n integer := 0;
begin
  if oid is null or bid is null then raise exception 'offline_invalid'; end if;
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  g := public.ground_check(gr);
  if w is not null and jsonb_typeof(w) <> 'object' then raise exception 'weather_invalid'; end if;

  -- Gleichzeitige Uploads derselben Session nacheinander abarbeiten
  perform pg_advisory_xact_lock(hashtext(oid::text));
  select id, created_by into sid, owner from public.sessions where offline_id = oid;
  if sid is not null then
    if owner is distinct from auth.uid() then raise exception 'offline_invalid'; end if;
    if exists (select 1 from public.runs where session_id = sid and offline_batch = bid) then return sid; end if;
  else
    t := public.track_of_group(tid, gid);
    if t.id is not null then dist := t.distance; end if;
    if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
    insert into public.sessions (group_id, created_by, distance, sync_code, status, created_at, place, lat, lon,
        weather, track_id, wind_along, ground, offline_id)
      values (gid, auth.uid(), dist, 'OFFL', 'closed', at, nullif(left(btrim(coalesce(place_name, '')), 80), ''), la, lo,
        w, t.id, public.wind_along(w, t.id), g, oid)
      returning id into sid;
  end if;

  select group_id into gid from public.sessions where id = sid;
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.group_members where group_id = gid and user_id = (it->>'user_id')::uuid) then
      raise exception 'runner_not_in_group';
    end if;
    if (it->>'time')::numeric <= 0 or (it->>'time')::numeric >= 1000 then raise exception 'runs_invalid'; end if;
    select o_kind, o_id into sk, si from public.shoe_for((it->>'user_id')::uuid, it->>'shoe_kind', nullif(it->>'shoe_id', '')::uuid);
    -- Zeitpunkt der Session, damit "Sprints pro Tag" den Tag der Aufnahme zaehlt
    insert into public.runs (session_id, user_id, time, recorded_by, shoe_kind, shoe_id, created_at, offline_batch)
      values (sid, (it->>'user_id')::uuid, round((it->>'time')::numeric, 2), auth.uid(), sk, si, at + n * interval '1 second', bid);
    n := n + 1;
  end loop;
  return sid;
end $$;

revoke execute on function public.wind_along(jsonb, uuid), public.track_of_group(uuid, uuid), public.ground_check(text),
  public.create_session(uuid, numeric, uuid),
  public.set_session_weather(uuid, text, double precision, double precision, jsonb, text),
  public.add_past_session(uuid, numeric, timestamptz, text, uuid),
  public.upload_offline_session(uuid, uuid, uuid, numeric, timestamptz, uuid, text, double precision, double precision, jsonb, text, jsonb)
  from public, anon;
revoke execute on function public.wind_along(jsonb, uuid), public.track_of_group(uuid, uuid), public.ground_check(text) from authenticated;
grant execute on function public.create_session(uuid, numeric, uuid),
  public.set_session_weather(uuid, text, double precision, double precision, jsonb, text),
  public.add_past_session(uuid, numeric, timestamptz, text, uuid),
  public.upload_offline_session(uuid, uuid, uuid, numeric, timestamptz, uuid, text, double precision, double precision, jsonb, text, jsonb)
  to authenticated;

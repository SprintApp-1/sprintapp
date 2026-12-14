-- Tickets 20, 21 und 23: Kartenausschnitt der Arena, Nebenmodi (Start ueben, lange Strecken, Staffel), Profil
-- Im Supabase SQL Editor ausfuehren, nach 0009_session_conditions_offline.sql.
-- Ticket 22 (Ton, drehbare Ziellinie) braucht keine SQL.

------------------------------------------------------------------------------------------------
-- Ticket 20: Kartenausschnitt
------------------------------------------------------------------------------------------------

-- A: Mitte der NLG Tartanbahn auf die Bahn statt auf die Schuladresse (nur, wenn noch der alte Punkt gilt)
update public.arenas set lat = 51.96300, lon = 8.65768, zoom = 17
  where name = 'NLG Tartanbahn' and lat = 51.96278 and lon = 8.65988;

-- B: eigener Ausschnitt pro Gruppe und Arena, aendern duerfen nur Gruppen-Admins
create table public.arena_views (
  group_id uuid not null references public.groups (id) on delete cascade,
  arena_id uuid not null references public.arenas (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  zoom smallint not null check (zoom between 3 and 21),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (group_id, arena_id)
);
alter table public.arena_views enable row level security;
create policy "Mitglieder sehen Ausschnitt" on public.arena_views
  for select to authenticated using (public.is_group_member(group_id));
revoke insert, update, delete on public.arena_views from anon, authenticated;

create function public.is_group_admin(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid() and role = 'admin')
$$;

create function public.set_arena_view(gid uuid, aid uuid, la double precision, lo double precision, z integer) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_group_admin(gid) then raise exception 'not_group_admin'; end if;
  if not exists (select 1 from public.arenas where id = aid) then raise exception 'arena_invalid'; end if;
  if la is null or lo is null or z is null or abs(la) > 90 or abs(lo) > 180 or z not between 3 and 21 then
    raise exception 'view_invalid';
  end if;
  insert into public.arena_views (group_id, arena_id, lat, lon, zoom, updated_by, updated_at)
    values (gid, aid, la, lo, z, auth.uid(), now())
    on conflict (group_id, arena_id) do update
      set lat = excluded.lat, lon = excluded.lon, zoom = excluded.zoom, updated_by = excluded.updated_by, updated_at = now();
end $$;

create function public.reset_arena_view(gid uuid, aid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_group_admin(gid) then raise exception 'not_group_admin'; end if;
  delete from public.arena_views where group_id = gid and arena_id = aid;
end $$;

------------------------------------------------------------------------------------------------
-- Ticket 21: Nebenmodi
------------------------------------------------------------------------------------------------

-- Art der Session: normaler Sprint, Start ueben oder Staffel 4 x 100 m
alter table public.sessions add column kind text not null default 'sprint' check (kind in ('sprint', 'start', 'relay'));

-- Ganze Runde (400 m): Start = Ziel, keine Laufrichtung
alter table public.tracks add column loop boolean not null default false;

-- Ab 300 m kein Wind laengs der Bahn (die Bahn dreht sich, der Wind hebt sich grob auf)
create or replace function public.wind_along(w jsonb, tid uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare b numeric; dist numeric; lp boolean; v double precision; d double precision;
begin
  if w is null or tid is null then return null; end if;
  select bearing, distance, loop into b, dist, lp from public.tracks where id = tid;
  if dist >= 300 or lp then return null; end if;
  begin
    v := (w->>'wind')::double precision;
    d := (w->>'windDir')::double precision;
  exception when others then return null;
  end;
  if b is null or v is null or d is null then return null; end if;
  return round((-(v / 3.6) * cos(radians(d - b::double precision)))::numeric, 1);
end $$;

-- Art und Distanz pruefen: Start ueben bis 60 m, Staffel immer 400 m
create function public.kind_check(k text, dist numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if k is null or k not in ('sprint', 'start', 'relay') then raise exception 'kind_invalid'; end if;
  if k = 'relay' then return 400; end if;
  if dist is null or dist <= 0 or dist > 10000 or (k = 'start' and dist > 60) then raise exception 'distance_invalid'; end if;
  return dist;
end $$;

-- Strecken: mit Runde (Start = Ziel)
drop function public.add_track(uuid, uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision);
drop function public.update_track(uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision);

create function public.track_check2(track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision, c_lo double precision, lp boolean) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if not coalesce(lp, false) then return public.track_check(track_name, dist, s_la, s_lo, f_la, f_lo, c_la, c_lo); end if;
  if track_name is null or char_length(btrim(track_name)) not between 1 and 40 then raise exception 'track_name_invalid'; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  if s_la is null or s_lo is null or abs(s_la) > 90 or abs(s_lo) > 180 or c_la is not null or c_lo is not null then
    raise exception 'track_points_invalid';
  end if;
  return 0;
end $$;

create function public.add_track(gid uuid, aid uuid, track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision default null, c_lo double precision default null, lp boolean default false) returns public.tracks
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tracks; b numeric;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if not exists (select 1 from public.arenas where id = aid) then raise exception 'arena_invalid'; end if;
  lp := coalesce(lp, false);
  -- Bei einer Runde liegt das Ziel genau auf dem Start
  if lp then f_la := s_la; f_lo := s_lo; end if;
  b := public.track_check2(track_name, dist, s_la, s_lo, f_la, f_lo, c_la, c_lo, lp);
  if (select count(*) from public.tracks where group_id = gid) >= 200 then raise exception 'too_many_tracks'; end if;
  insert into public.tracks (group_id, arena_id, name, distance, start_lat, start_lon, curve_lat, curve_lon, finish_lat, finish_lon, bearing, loop, created_by)
    values (gid, aid, btrim(track_name), round(dist, 1), s_la, s_lo, c_la, c_lo, f_la, f_lo, b, lp, auth.uid())
    returning * into t;
  return t;
end $$;

create function public.update_track(tid uuid, track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision default null, c_lo double precision default null, lp boolean default false) returns public.tracks
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tracks; b numeric;
begin
  if not public.can_edit_track(tid) then raise exception 'track_not_allowed'; end if;
  lp := coalesce(lp, false);
  if lp then f_la := s_la; f_lo := s_lo; end if;
  b := public.track_check2(track_name, dist, s_la, s_lo, f_la, f_lo, c_la, c_lo, lp);
  update public.tracks set name = btrim(track_name), distance = round(dist, 1),
      start_lat = s_la, start_lon = s_lo, curve_lat = c_la, curve_lon = c_lo, finish_lat = f_la, finish_lon = f_lo,
      bearing = b, loop = lp, updated_at = now()
    where id = tid returning * into t;
  return t;
end $$;

-- Sessions mit Art
drop function public.create_session(uuid, numeric, uuid);
create function public.create_session(gid uuid, dist numeric, tid uuid default null, k text default 'sprint') returns public.sessions
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.sessions;
  t public.tracks;
  code text;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  t := public.track_of_group(tid, gid);
  if t.id is not null then dist := t.distance; end if;
  dist := public.kind_check(coalesce(k, 'sprint'), dist);
  update public.sessions set status = 'closed' where status = 'open' and created_at < now() - interval '12 hours';
  for i in 1..50 loop
    code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.sessions where status = 'open' and sync_code = code);
    code := null;
  end loop;
  if code is null then raise exception 'no_free_code'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code, track_id, kind)
    values (gid, auth.uid(), dist, code, t.id, coalesce(k, 'sprint')) returning * into s;
  return s;
end $$;

drop function public.add_past_session(uuid, numeric, timestamptz, text, uuid);
create function public.add_past_session(gid uuid, dist numeric, at timestamptz, place_name text, tid uuid default null,
  k text default 'sprint') returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid; t public.tracks;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  t := public.track_of_group(tid, gid);
  if t.id is not null then dist := t.distance; end if;
  dist := public.kind_check(coalesce(k, 'sprint'), dist);
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code, status, created_at, place, manual, track_id, kind)
    values (gid, auth.uid(), dist, '----', 'closed', at, nullif(left(btrim(coalesce(place_name, '')), 80), ''), true, t.id, coalesce(k, 'sprint'))
    returning id into sid;
  return sid;
end $$;

-- Offline-Upload mit Art (Staffeln gibt es offline nicht)
drop function public.upload_offline_session(uuid, uuid, uuid, numeric, timestamptz, uuid, text, double precision, double precision, jsonb, text, jsonb);
create function public.upload_offline_session(oid uuid, bid uuid, gid uuid, dist numeric, at timestamptz,
  tid uuid, place_name text, la double precision, lo double precision, w jsonb, gr text, items jsonb,
  k text default 'sprint') returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  sid uuid; owner uuid; t public.tracks; g text;
  it jsonb; sk text; si uuid; n integer := 0;
begin
  if oid is null or bid is null or coalesce(k, 'sprint') = 'relay' then raise exception 'offline_invalid'; end if;
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  g := public.ground_check(gr);
  if w is not null and jsonb_typeof(w) <> 'object' then raise exception 'weather_invalid'; end if;

  perform pg_advisory_xact_lock(hashtext(oid::text));
  select id, created_by into sid, owner from public.sessions where offline_id = oid;
  if sid is not null then
    if owner is distinct from auth.uid() then raise exception 'offline_invalid'; end if;
    if exists (select 1 from public.runs where session_id = sid and offline_batch = bid) then return sid; end if;
  else
    t := public.track_of_group(tid, gid);
    if t.id is not null then dist := t.distance; end if;
    dist := public.kind_check(coalesce(k, 'sprint'), dist);
    insert into public.sessions (group_id, created_by, distance, sync_code, status, created_at, place, lat, lon,
        weather, track_id, wind_along, ground, offline_id, kind)
      values (gid, auth.uid(), dist, 'OFFL', 'closed', at, nullif(left(btrim(coalesce(place_name, '')), 80), ''), la, lo,
        w, t.id, public.wind_along(w, t.id), g, oid, coalesce(k, 'sprint'))
      returning id into sid;
  end if;

  select group_id into gid from public.sessions where id = sid;
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.group_members where group_id = gid and user_id = (it->>'user_id')::uuid) then
      raise exception 'runner_not_in_group';
    end if;
    if (it->>'time')::numeric <= 0 or (it->>'time')::numeric >= 1000 then raise exception 'runs_invalid'; end if;
    select o_kind, o_id into sk, si from public.shoe_for((it->>'user_id')::uuid, it->>'shoe_kind', nullif(it->>'shoe_id', '')::uuid);
    insert into public.runs (session_id, user_id, time, recorded_by, shoe_kind, shoe_id, created_at, offline_batch)
      values (sid, (it->>'user_id')::uuid, round((it->>'time')::numeric, 2), auth.uid(), sk, si, at + n * interval '1 second', bid);
    n := n + 1;
  end loop;
  return sid;
end $$;

-- Staffel: vier Personen in Reihenfolge, Gesamtzeit, drei Wechsel (Zeit seit dem Schuss, optional)
create table public.relays (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  runners uuid[] not null check (cardinality(runners) = 4),
  total numeric(6, 2) not null check (total > 0 and total < 1000),
  exchanges numeric(6, 2)[] check (exchanges is null or cardinality(exchanges) = 3),
  recorded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  edited_by uuid references public.profiles (id) on delete set null
);
create index relays_session on public.relays (session_id);
alter table public.relays enable row level security;
create policy "Mitglieder sehen Staffeln" on public.relays
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and public.is_group_member(s.group_id)));
revoke insert, update, delete on public.relays from anon, authenticated;

-- Wer in einer Session eine Staffel gespeichert hat, darf die Session auch bearbeiten
create or replace function public.can_edit_session(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sessions s
    where s.id = sid and public.is_group_member(s.group_id)
      and (s.created_by = auth.uid() or public.is_admin()
           or exists (select 1 from public.runs r where r.session_id = sid and r.recorded_by = auth.uid())
           or exists (select 1 from public.relays r where r.session_id = sid and r.recorded_by = auth.uid()))
  )
$$;

create function public.relay_check(sid uuid, rs uuid[], tot numeric, ex numeric[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid; k text;
begin
  select group_id, kind into gid, k from public.sessions where id = sid;
  if k is distinct from 'relay' then raise exception 'kind_invalid'; end if;
  if rs is null or cardinality(rs) <> 4 or array_position(rs, null) is not null
     or (select count(distinct x) from unnest(rs) x) <> 4 then raise exception 'relay_runners_invalid'; end if;
  if exists (select 1 from unnest(rs) x where not exists (select 1 from public.group_members where group_id = gid and user_id = x)) then
    raise exception 'runner_not_in_group';
  end if;
  if tot is null or tot <= 0 or tot >= 1000 then raise exception 'runs_invalid'; end if;
  if ex is not null and (cardinality(ex) <> 3 or array_position(ex, null) is not null
     or not (0 < ex[1] and ex[1] < ex[2] and ex[2] < ex[3] and ex[3] < tot)) then
    raise exception 'relay_splits_invalid';
  end if;
end $$;

create function public.save_relay(sid uuid, rs uuid[], tot numeric, ex numeric[] default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid;
begin
  if not exists (select 1 from public.sessions s where s.id = sid and public.is_group_member(s.group_id)) then
    raise exception 'not_group_member';
  end if;
  perform public.relay_check(sid, rs, tot, ex);
  insert into public.relays (session_id, runners, total, exchanges, recorded_by)
    values (sid, rs, round(tot, 2), ex, auth.uid()) returning id into rid;
  return rid;
end $$;

create function public.can_edit_relay(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.relays r join public.sessions s on s.id = r.session_id
    where r.id = rid and public.is_group_member(s.group_id)
      and (r.recorded_by = auth.uid() or s.created_by = auth.uid() or public.is_admin())
  )
$$;

create function public.update_relay(rid uuid, rs uuid[], tot numeric, ex numeric[] default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid;
begin
  if not public.can_edit_relay(rid) then raise exception 'not_allowed'; end if;
  select session_id into sid from public.relays where id = rid;
  perform public.relay_check(sid, rs, tot, ex);
  update public.relays set runners = rs, total = round(tot, 2), exchanges = ex, edited_at = now(), edited_by = auth.uid()
    where id = rid;
end $$;

create function public.delete_relay(rid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.can_edit_relay(rid) then raise exception 'not_allowed'; end if;
  delete from public.relays where id = rid;
end $$;

------------------------------------------------------------------------------------------------
-- Ticket 23: Profil
------------------------------------------------------------------------------------------------

-- Profilbild als kleine Data-URL (256 x 256 JPEG), lesen duerfen alle Mitglieder wie beim Namen
alter table public.profiles add column avatar text
  check (avatar is null or (char_length(avatar) <= 60000 and avatar like 'data:image/jpeg;base64,%'));

create function public.set_my_name(new_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare n text := btrim(coalesce(new_name, ''));
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  if char_length(n) not between 2 and 24 then raise exception 'name_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n) and id <> auth.uid()) then raise exception 'name_taken'; end if;
  update public.profiles set name = n where id = auth.uid();
end $$;

create function public.set_my_avatar(img text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  if img is not null and (char_length(img) > 60000 or img not like 'data:image/jpeg;base64,%'
     or substr(img, 24) !~ '^[A-Za-z0-9+/]+=*$') then
    raise exception 'avatar_invalid';
  end if;
  update public.profiles set avatar = img where id = auth.uid();
end $$;

------------------------------------------------------------------------------------------------
-- Rechte
------------------------------------------------------------------------------------------------

revoke execute on function public.is_group_admin(uuid), public.kind_check(text, numeric),
  public.track_check2(text, numeric, double precision, double precision, double precision, double precision, double precision, double precision, boolean),
  public.relay_check(uuid, uuid[], numeric, numeric[]), public.can_edit_relay(uuid)
  from public, anon, authenticated;
revoke execute on function
  public.set_arena_view(uuid, uuid, double precision, double precision, integer), public.reset_arena_view(uuid, uuid),
  public.add_track(uuid, uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision, boolean),
  public.update_track(uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision, boolean),
  public.create_session(uuid, numeric, uuid, text),
  public.add_past_session(uuid, numeric, timestamptz, text, uuid, text),
  public.upload_offline_session(uuid, uuid, uuid, numeric, timestamptz, uuid, text, double precision, double precision, jsonb, text, jsonb, text),
  public.save_relay(uuid, uuid[], numeric, numeric[]), public.update_relay(uuid, uuid[], numeric, numeric[]), public.delete_relay(uuid),
  public.set_my_name(text), public.set_my_avatar(text)
  from public, anon;
grant execute on function
  public.set_arena_view(uuid, uuid, double precision, double precision, integer), public.reset_arena_view(uuid, uuid),
  public.add_track(uuid, uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision, boolean),
  public.update_track(uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision, boolean),
  public.create_session(uuid, numeric, uuid, text),
  public.add_past_session(uuid, numeric, timestamptz, text, uuid, text),
  public.upload_offline_session(uuid, uuid, uuid, numeric, timestamptz, uuid, text, double precision, double precision, jsonb, text, jsonb, text),
  public.save_relay(uuid, uuid[], numeric, numeric[]), public.update_relay(uuid, uuid[], numeric, numeric[]), public.delete_relay(uuid),
  public.set_my_name(text), public.set_my_avatar(text)
  to authenticated;

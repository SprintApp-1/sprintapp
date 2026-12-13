-- Ticket 13: Arenen und Strecken auf der Karte
-- Im Supabase SQL Editor ausfuehren, nach 0007_shoes.sql.
-- Arenen sieht jeder mit Profil. Strecken gehoeren einer Gruppe: alle Mitglieder sehen sie und duerfen neue anlegen,
-- aendern und loeschen duerfen nur, wer sie angelegt hat, und die Admins der Gruppe.

create table public.arenas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40 and name = btrim(name)),
  place text,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  zoom smallint not null default 17 check (zoom between 3 and 21),
  created_at timestamptz not null default now()
);

alter table public.arenas enable row level security;
create policy "Mitglieder sehen Arenen" on public.arenas
  for select to authenticated using (public.is_member());
revoke insert, update, delete on public.arenas from anon, authenticated;

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  arena_id uuid not null references public.arenas (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  distance numeric(6, 1) not null check (distance > 0 and distance <= 10000),
  start_lat double precision not null, start_lon double precision not null,
  -- nur bei Kurvenstrecken (200 m): Ende der Kurve, ab hier zaehlt die Zielgerade fuer den Wind
  curve_lat double precision, curve_lon double precision,
  finish_lat double precision not null, finish_lon double precision not null,
  -- Laufrichtung in Grad (0 = Nord, 90 = Ost): Start -> Ziel, bei Kurve Kurvenausgang -> Ziel
  bearing numeric(5, 1) not null check (bearing >= 0 and bearing < 360),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check ((curve_lat is null) = (curve_lon is null))
);
create index tracks_group_arena on public.tracks (group_id, arena_id, distance);

alter table public.tracks enable row level security;
create policy "Mitglieder sehen Strecken" on public.tracks
  for select to authenticated using (public.is_group_member(group_id));
revoke insert, update, delete on public.tracks from anon, authenticated;

-- Richtung von Punkt 1 nach Punkt 2 in Grad (0 = Nord, im Uhrzeigersinn)
create function public.geo_bearing(la1 double precision, lo1 double precision, la2 double precision, lo2 double precision)
returns numeric language sql immutable set search_path = '' as $$
  select round(((degrees(atan2(
    sin(radians(lo2 - lo1)) * cos(radians(la2)),
    cos(radians(la1)) * sin(radians(la2)) - sin(radians(la1)) * cos(radians(la2)) * cos(radians(lo2 - lo1))
  )) + 360)::numeric % 360), 1) % 360
$$;

-- Punkte pruefen und Laufrichtung berechnen
create function public.track_check(track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision, c_lo double precision) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if track_name is null or char_length(btrim(track_name)) not between 1 and 40 then raise exception 'track_name_invalid'; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  if s_la is null or s_lo is null or f_la is null or f_lo is null
     or (c_la is null) <> (c_lo is null)
     or abs(s_la) > 90 or abs(f_la) > 90 or abs(coalesce(c_la, 0)) > 90
     or abs(s_lo) > 180 or abs(f_lo) > 180 or abs(coalesce(c_lo, 0)) > 180 then
    raise exception 'track_points_invalid';
  end if;
  if (coalesce(c_la, s_la), coalesce(c_lo, s_lo)) = (f_la, f_lo) then raise exception 'track_points_invalid'; end if;
  return public.geo_bearing(coalesce(c_la, s_la), coalesce(c_lo, s_lo), f_la, f_lo);
end $$;

-- Darf der aktuelle Nutzer diese Strecke aendern? Wer sie angelegt hat, und Admins der Gruppe.
create function public.can_edit_track(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tracks t
    where t.id = tid and public.is_group_member(t.group_id)
      and (t.created_by = auth.uid() or exists (
        select 1 from public.group_members m where m.group_id = t.group_id and m.user_id = auth.uid() and m.role = 'admin'))
  )
$$;

create function public.add_track(gid uuid, aid uuid, track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision default null, c_lo double precision default null) returns public.tracks
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tracks; b numeric;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if not exists (select 1 from public.arenas where id = aid) then raise exception 'arena_invalid'; end if;
  b := public.track_check(track_name, dist, s_la, s_lo, f_la, f_lo, c_la, c_lo);
  if (select count(*) from public.tracks where group_id = gid) >= 200 then raise exception 'too_many_tracks'; end if;
  insert into public.tracks (group_id, arena_id, name, distance, start_lat, start_lon, curve_lat, curve_lon, finish_lat, finish_lon, bearing, created_by)
    values (gid, aid, btrim(track_name), round(dist, 1), s_la, s_lo, c_la, c_lo, f_la, f_lo, b, auth.uid())
    returning * into t;
  return t;
end $$;

create function public.update_track(tid uuid, track_name text, dist numeric,
  s_la double precision, s_lo double precision, f_la double precision, f_lo double precision,
  c_la double precision default null, c_lo double precision default null) returns public.tracks
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tracks; b numeric;
begin
  if not public.can_edit_track(tid) then raise exception 'track_not_allowed'; end if;
  b := public.track_check(track_name, dist, s_la, s_lo, f_la, f_lo, c_la, c_lo);
  update public.tracks set name = btrim(track_name), distance = round(dist, 1),
      start_lat = s_la, start_lon = s_lo, curve_lat = c_la, curve_lon = c_lo, finish_lat = f_la, finish_lon = f_lo,
      bearing = b, updated_at = now()
    where id = tid returning * into t;
  return t;
end $$;

create function public.delete_track(tid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.can_edit_track(tid) then raise exception 'track_not_allowed'; end if;
  delete from public.tracks where id = tid;
end $$;

revoke execute on function public.geo_bearing(double precision, double precision, double precision, double precision),
  public.track_check(text, numeric, double precision, double precision, double precision, double precision, double precision, double precision),
  public.can_edit_track(uuid),
  public.add_track(uuid, uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision),
  public.update_track(uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision),
  public.delete_track(uuid) from public, anon;
grant execute on function public.can_edit_track(uuid),
  public.add_track(uuid, uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision),
  public.update_track(uuid, text, numeric, double precision, double precision, double precision, double precision, double precision, double precision),
  public.delete_track(uuid) to authenticated;

-- Vorinstallierte Arena: Tartanbahn am Niklas-Luhmann-Gymnasium, Ravensberger Strasse 11, Oerlinghausen.
-- Die Punkte der Strecken setzt jede Gruppe selbst auf dem Satellitenbild.
insert into public.arenas (name, place, lat, lon, zoom)
  values ('NLG Tartanbahn', 'Niklas-Luhmann-Gymnasium, Oerlinghausen', 51.96278, 8.65988, 17);

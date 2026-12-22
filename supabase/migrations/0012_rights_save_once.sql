-- Tickets 27 und 31: Speichern genau einmal, Rechte und Pruefungen nachschaerfen
-- Im Supabase SQL Editor ausfuehren, nach 0011_guests.sql.
-- Vertraegt sich mit der App-Version davor: die neuen Parameter sind optional.

------------------------------------------------------------------------------------------------
-- Ticket 27: jedes Paket Zeiten wird nur einmal gespeichert
------------------------------------------------------------------------------------------------

-- Kennung (vom Handy) jedes gespeicherten Pakets. Lesen und schreiben nur die Funktionen unten.
create table public.save_batches (
  id uuid primary key,
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.save_batches enable row level security;
revoke all on public.save_batches from anon, authenticated;

-- true = Paket ist neu, false = schon gespeichert. Gleichzeitige Versuche warten aufeinander (Primaerschluessel).
create function public.claim_batch(bid uuid, sid uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if bid is null then return true; end if;
  insert into public.save_batches (id, session_id, user_id) values (bid, sid, auth.uid()) on conflict do nothing;
  if found then return true; end if;
  if exists (select 1 from public.save_batches where id = bid and session_id = sid and user_id = auth.uid()) then return false; end if;
  raise exception 'batch_invalid';
end $$;

-- Zeitpunkt des Laufs, wenn das Paket spaeter hochkommt: nie vor der Session und nie in der Zukunft
create function public.run_time(sid uuid, at timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when at is not null and at <= now() and at >= (select created_at from public.sessions where id = sid) then at else now() end
$$;

drop function public.save_runs(uuid, jsonb);
create function public.save_runs(sid uuid, items jsonb, bid uuid default null, at timestamptz default null) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  gid uuid;
  it jsonb;
  n integer := 0;
  sk text; si uuid;
  ts timestamptz;
begin
  select group_id into gid from public.sessions where id = sid;
  if gid is null or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  if not public.claim_batch(bid, sid) then return jsonb_array_length(items); end if;
  ts := public.run_time(sid, at);
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.group_members where group_id = gid and user_id = (it->>'user_id')::uuid) then
      raise exception 'runner_not_in_group';
    end if;
    if (it->>'time')::numeric <= 0 or (it->>'time')::numeric >= 1000 then raise exception 'runs_invalid'; end if;
    select o_kind, o_id into sk, si from public.shoe_for((it->>'user_id')::uuid, it->>'shoe_kind', nullif(it->>'shoe_id', '')::uuid);
    insert into public.runs (session_id, user_id, time, recorded_by, shoe_kind, shoe_id, created_at)
      values (sid, (it->>'user_id')::uuid, round((it->>'time')::numeric, 2), auth.uid(), sk, si, ts);
    n := n + 1;
  end loop;
  return n;
end $$;

drop function public.save_relay(uuid, uuid[], numeric, numeric[]);
create function public.save_relay(sid uuid, rs uuid[], tot numeric, ex numeric[] default null, bid uuid default null,
  at timestamptz default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid;
begin
  if not exists (select 1 from public.sessions s where s.id = sid and public.is_group_member(s.group_id)) then
    raise exception 'not_group_member';
  end if;
  perform public.relay_check(sid, rs, tot, ex);
  if not public.claim_batch(bid, sid) then return null; end if;
  insert into public.relays (session_id, runners, total, exchanges, recorded_by, created_at)
    values (sid, rs, round(tot, 2), ex, auth.uid(), public.run_time(sid, at)) returning id into rid;
  return rid;
end $$;

drop function public.add_run(uuid, numeric, uuid, text, uuid);
create function public.add_run(sid uuid, new_time numeric, new_user uuid, new_kind text default null, new_shoe uuid default null,
  bid uuid default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid; rid uuid; sk text; si uuid;
begin
  if not public.can_edit_session(sid) then raise exception 'not_allowed'; end if;
  if new_time is null or new_time <= 0 or new_time >= 1000 then raise exception 'runs_invalid'; end if;
  select group_id into gid from public.sessions where id = sid;
  if not exists (select 1 from public.group_members where group_id = gid and user_id = new_user) then
    raise exception 'runner_not_in_group';
  end if;
  if not public.claim_batch(bid, sid) then return null; end if;
  select o_kind, o_id into sk, si from public.shoe_for(new_user, new_kind, new_shoe);
  insert into public.runs (session_id, user_id, time, recorded_by, edited_at, edited_by, shoe_kind, shoe_id)
    values (sid, new_user, round(new_time, 2), auth.uid(), now(), auth.uid(), sk, si)
    returning id into rid;
  return rid;
end $$;

------------------------------------------------------------------------------------------------
-- Ticket 31: Wetter und Koordinaten pruefen
------------------------------------------------------------------------------------------------

-- Nur bekannte Felder und Zahlen in sinnvollen Grenzen. Passt etwas nicht: null.
create function public.weather_clean(w jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; lo numeric; hi numeric; r jsonb := '{}';
begin
  if w is null or jsonb_typeof(w) <> 'object' then return null; end if;
  for k, lo, hi in values ('temp', -60, 60), ('wind', 0, 400), ('windDir', 0, 360), ('precip', 0, 500), ('code', 0, 99) loop
    if jsonb_typeof(w->k) is distinct from 'number' then return null; end if;
    if (w->>k)::numeric not between lo and hi then return null; end if;
    r := r || jsonb_build_object(k, w->k);
  end loop;
  if jsonb_typeof(w->'rain3h') = 'number' and (w->>'rain3h')::numeric between 0 and 500 then
    r := r || jsonb_build_object('rain3h', w->'rain3h');
  end if;
  if w->>'src' in ('live', 'archive', 'hand') then r := r || jsonb_build_object('src', w->'src'); end if;
  return r;
end $$;

create function public.coords_ok(la double precision, lo double precision) returns boolean
language sql immutable set search_path = '' as $$
  select (la is null and lo is null) or coalesce(la between -90 and 90 and lo between -180 and 180, false)
$$;

create or replace function public.set_session_weather(sid uuid, place_name text, la double precision, lo double precision, w jsonb,
  gr text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare g text; wc jsonb := public.weather_clean(w);
begin
  if not public.can_edit_session(sid) then raise exception 'not_allowed'; end if;
  g := public.ground_check(gr);
  if w is not null and jsonb_typeof(w) <> 'null' and wc is null then raise exception 'weather_invalid'; end if;
  if not public.coords_ok(la, lo) then raise exception 'place_invalid'; end if;
  update public.sessions
    set place = nullif(left(btrim(coalesce(place_name, '')), 80), ''), lat = la, lon = lo, weather = wc,
        ground = g, wind_along = public.wind_along(wc, track_id)
    where id = sid;
end $$;

-- Offline-Upload: Mitgliedschaft in der Gruppe der Session pruefen. Unbrauchbares Wetter oder Koordinaten
-- fallen weg, damit die Zeiten trotzdem ankommen.
create or replace function public.upload_offline_session(oid uuid, bid uuid, gid uuid, dist numeric, at timestamptz,
  tid uuid, place_name text, la double precision, lo double precision, w jsonb, gr text, items jsonb,
  k text default 'sprint') returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  sid uuid; owner uuid; sgid uuid; t public.tracks; g text;
  it jsonb; sk text; si uuid; n integer := 0;
begin
  if oid is null or bid is null or coalesce(k, 'sprint') = 'relay' then raise exception 'offline_invalid'; end if;
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  g := public.ground_check(gr);
  w := public.weather_clean(w);
  if not public.coords_ok(la, lo) then la := null; lo := null; end if;

  perform pg_advisory_xact_lock(hashtext(oid::text));
  select id, created_by, group_id into sid, owner, sgid from public.sessions where offline_id = oid;
  if sid is not null then
    if owner is distinct from auth.uid() or sgid <> gid then raise exception 'offline_invalid'; end if;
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

  -- Auch wenn alle Zeiten des Pakets spaeter geloescht wurden, kommt es nicht noch einmal
  if not public.claim_batch(bid, sid) then return sid; end if;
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

------------------------------------------------------------------------------------------------
-- Ticket 31: Profile und Schuhe nur fuer Leute, mit denen man eine Gruppe teilt (und den App-Admin)
------------------------------------------------------------------------------------------------

create function public.shares_group_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.shares_group(auth.uid(), other)
$$;

drop policy "Mitglieder sehen Profile" on public.profiles;
create policy "Mitglieder sehen Profile" on public.profiles
  for select to authenticated using (
    public.is_member() and case when guest_of is null then public.shares_group_with(id) or public.is_admin()
                                else public.is_group_member(guest_of) end);

drop policy "Schuhe sehen" on public.shoes;
create policy "Schuhe sehen" on public.shoes
  for select to authenticated using (public.shares_group_with(owner));

------------------------------------------------------------------------------------------------
-- Ticket 31: private Verbindung zwischen Start- und Zielgeraet (Supabase Realtime)
-- Kanal 'sprint-<Session>' nur fuer Mitglieder der Gruppe dieser Session.
------------------------------------------------------------------------------------------------

create function public.can_join_session(topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if topic is null or topic !~ '^sprint-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  return exists (select 1 from public.sessions s where s.id = substr(topic, 8)::uuid and public.is_group_member(s.group_id));
end $$;

create policy "Sprintapp: Gruppe empfaengt" on realtime.messages
  for select to authenticated
  using (extension in ('broadcast', 'presence') and public.can_join_session((select realtime.topic())));
create policy "Sprintapp: Gruppe sendet" on realtime.messages
  for insert to authenticated
  with check (extension in ('broadcast', 'presence') and public.can_join_session((select realtime.topic())));

------------------------------------------------------------------------------------------------
-- Rechte
------------------------------------------------------------------------------------------------

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

revoke execute on function public.claim_batch(uuid, uuid), public.run_time(uuid, timestamptz), public.weather_clean(jsonb),
  public.coords_ok(double precision, double precision), public.shares_group(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function
  public.save_runs(uuid, jsonb, uuid, timestamptz), public.save_relay(uuid, uuid[], numeric, numeric[], uuid, timestamptz),
  public.add_run(uuid, numeric, uuid, text, uuid, uuid), public.shares_group_with(uuid), public.can_join_session(text),
  public.is_member(), public.is_admin(), public.is_group_member(uuid), public.create_invite(), public.redeem_invite(text, text)
  from public, anon;
grant execute on function
  public.save_runs(uuid, jsonb, uuid, timestamptz), public.save_relay(uuid, uuid[], numeric, numeric[], uuid, timestamptz),
  public.add_run(uuid, numeric, uuid, text, uuid, uuid), public.shares_group_with(uuid), public.can_join_session(text),
  public.is_member(), public.is_admin(), public.is_group_member(uuid), public.create_invite(), public.redeem_invite(text, text)
  to authenticated;

notify pgrst, 'reload schema';

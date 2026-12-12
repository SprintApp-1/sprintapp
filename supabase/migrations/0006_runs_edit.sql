-- Ticket 12: Zeiten einer gespeicherten Session bearbeiten
-- Im Supabase SQL Editor ausfuehren, nach 0005_key_normalize.sql.
-- Bearbeiten darf: wer die Zeit gespeichert hat, wer die Session angelegt hat, und Admins.
-- Ausserdem: alte Sessions ohne Aufnahme nachtragen.

alter table public.runs
  add column edited_at timestamptz,
  add column edited_by uuid references public.profiles (id) on delete set null;

-- Darf der aktuelle Nutzer diese Zeit bearbeiten?
create function public.can_edit_run(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.runs r join public.sessions s on s.id = r.session_id
    where r.id = rid and public.is_group_member(s.group_id)
      and (r.recorded_by = auth.uid() or s.created_by = auth.uid() or public.is_admin())
  )
$$;

-- Darf der aktuelle Nutzer in dieser Session Zeiten nachtragen?
create function public.can_edit_session(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sessions s
    where s.id = sid and public.is_group_member(s.group_id)
      and (s.created_by = auth.uid() or public.is_admin()
           or exists (select 1 from public.runs r where r.session_id = sid and r.recorded_by = auth.uid()))
  )
$$;

create function public.update_run(rid uuid, new_time numeric, new_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid;
begin
  if not public.can_edit_run(rid) then raise exception 'not_allowed'; end if;
  if new_time is null or new_time <= 0 or new_time >= 1000 then raise exception 'runs_invalid'; end if;
  select s.group_id into gid from public.runs r join public.sessions s on s.id = r.session_id where r.id = rid;
  if not exists (select 1 from public.group_members where group_id = gid and user_id = new_user) then
    raise exception 'runner_not_in_group';
  end if;
  update public.runs
    set time = round(new_time, 2), user_id = new_user, edited_at = now(), edited_by = auth.uid()
    where id = rid and (time <> round(new_time, 2) or user_id <> new_user);
end $$;

create function public.delete_run(rid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.can_edit_run(rid) then raise exception 'not_allowed'; end if;
  delete from public.runs where id = rid;
end $$;

create function public.add_run(sid uuid, new_time numeric, new_user uuid) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid; rid uuid;
begin
  if not public.can_edit_session(sid) then raise exception 'not_allowed'; end if;
  if new_time is null or new_time <= 0 or new_time >= 1000 then raise exception 'runs_invalid'; end if;
  select group_id into gid from public.sessions where id = sid;
  if not exists (select 1 from public.group_members where group_id = gid and user_id = new_user) then
    raise exception 'runner_not_in_group';
  end if;
  insert into public.runs (session_id, user_id, time, recorded_by, edited_at, edited_by)
    values (sid, new_user, round(new_time, 2), auth.uid(), now(), auth.uid())
    returning id into rid;
  return rid;
end $$;

-- Alte Session ohne Aufnahme nachtragen (Datum, Distanz, Ort). Zeiten danach mit add_run.
alter table public.sessions add column manual boolean not null default false;

create function public.add_past_session(gid uuid, dist numeric, at timestamptz, place_name text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid;
begin
  if not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if dist is null or dist <= 0 or dist > 10000 then raise exception 'distance_invalid'; end if;
  if at is null or at > now() + interval '1 day' or at < timestamptz '2000-01-01' then raise exception 'date_invalid'; end if;
  insert into public.sessions (group_id, created_by, distance, sync_code, status, created_at, place, manual)
    values (gid, auth.uid(), dist, '----', 'closed', at, nullif(left(btrim(coalesce(place_name, '')), 80), ''), true)
    returning id into sid;
  return sid;
end $$;

-- Leere nachgetragene Session wieder loeschen (nur wer sie angelegt hat oder Admin)
create function public.delete_session(sid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sessions s where s.id = sid and public.is_group_member(s.group_id)
                 and (s.created_by = auth.uid() or public.is_admin())) then
    raise exception 'not_allowed';
  end if;
  delete from public.sessions where id = sid;
end $$;

revoke execute on function public.add_past_session(uuid, numeric, timestamptz, text), public.delete_session(uuid) from public, anon;
grant execute on function public.add_past_session(uuid, numeric, timestamptz, text), public.delete_session(uuid) to authenticated;

revoke execute on function public.can_edit_run(uuid), public.can_edit_session(uuid),
  public.update_run(uuid, numeric, uuid), public.delete_run(uuid), public.add_run(uuid, numeric, uuid) from public, anon;
grant execute on function public.can_edit_run(uuid), public.can_edit_session(uuid),
  public.update_run(uuid, numeric, uuid), public.delete_run(uuid), public.add_run(uuid, numeric, uuid) to authenticated;

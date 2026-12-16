-- Ticket 25: Personen ohne Account in der Gruppe
-- Im Supabase SQL Editor ausfuehren, nach 0010_arena_view_modes_profile.sql.
-- Eine Person ohne Account ist ein Profil ohne Auth-Nutzer, das zu genau einer Gruppe gehoert.
-- Mit ihrem Personen-Code (PER-XXXX-XXXX) kann sie spaeter einen Account anlegen oder
-- ein bestehender Account uebernimmt ihre Zeiten.

------------------------------------------------------------------------------------------------
-- Profile ohne Auth-Nutzer erlauben
------------------------------------------------------------------------------------------------

alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles
  add column guest_of uuid references public.groups (id) on delete cascade,
  add column created_by uuid references public.profiles (id) on delete set null;
create index profiles_guest_of on public.profiles (guest_of) where guest_of is not null;

-- Bisher hat die Datenbank das Profil beim Loeschen eines Auth-Nutzers mitgeloescht. Das macht jetzt ein Trigger.
create function public.on_auth_user_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles where id = old.id and guest_of is null;
  return old;
end $$;
create trigger profiles_follow_auth_delete after delete on auth.users
  for each row execute function public.on_auth_user_deleted();

-- Namen: eindeutig unter echten Accounts; Personen ohne Account eindeutig pro Gruppe
drop index public.profiles_name_unique;
create unique index profiles_name_unique on public.profiles (lower(name)) where guest_of is null;
create unique index profiles_guest_name_unique on public.profiles (guest_of, lower(name)) where guest_of is not null;

-- Profile von Personen ohne Account sehen nur Mitglieder ihrer Gruppe
drop policy "Mitglieder sehen Profile" on public.profiles;
create policy "Mitglieder sehen Profile" on public.profiles
  for select to authenticated using (public.is_member() and (guest_of is null or public.is_group_member(guest_of)));

-- Ein echter Account ist ein Profil ohne guest_of mit der eigenen Auth-ID
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and guest_of is null)
$$;

-- Codes liegen getrennt, damit sie niemand ueber profiles lesen kann
create table public.guest_codes (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
create unique index guest_codes_norm on public.guest_codes (public.norm_key(code));
alter table public.guest_codes enable row level security;
revoke all on public.guest_codes from anon, authenticated;

------------------------------------------------------------------------------------------------
-- Anlegen, umbenennen, loeschen, Code zeigen
------------------------------------------------------------------------------------------------

-- Ist der Name in der Gruppe frei (unter Mitgliedern mit und ohne Account)?
create function public.guest_name_free(gid uuid, n text, except_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.group_members m join public.profiles p on p.id = m.user_id
    where m.group_id = gid and lower(p.name) = lower(n) and p.id is distinct from except_id
  )
$$;

create function public.add_guest(gid uuid, guest_name text) returns public.profiles
language plpgsql volatile security definer set search_path = '' as $$
declare
  n text := btrim(coalesce(guest_name, ''));
  p public.profiles;
  k text;
begin
  if not public.is_member() or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if not public.is_group_admin(gid) then raise exception 'not_group_admin'; end if;
  if char_length(n) not between 2 and 24 then raise exception 'name_invalid'; end if;
  if not public.guest_name_free(gid, n, null) then raise exception 'name_taken'; end if;
  if (select count(*) from public.profiles where guest_of = gid) >= 100 then raise exception 'too_many_guests'; end if;
  insert into public.profiles (id, name, guest_of, created_by)
    values (gen_random_uuid(), n, gid, auth.uid()) returning * into p;
  insert into public.group_members (group_id, user_id) values (gid, p.id);
  loop
    k := public.random_key('PER');
    begin
      insert into public.guest_codes (profile_id, code) values (p.id, k);
      exit;
    exception when unique_violation then -- sehr selten, dann neuer Code
    end;
  end loop;
  return p;
end $$;

create function public.rename_guest(pid uuid, new_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid; n text := btrim(coalesce(new_name, ''));
begin
  select guest_of into gid from public.profiles where id = pid;
  if gid is null then raise exception 'guest_invalid'; end if;
  if not public.is_member() or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if not public.is_group_admin(gid) then raise exception 'not_group_admin'; end if;
  if char_length(n) not between 2 and 24 then raise exception 'name_invalid'; end if;
  if not public.guest_name_free(gid, n, pid) then raise exception 'name_taken'; end if;
  update public.profiles set name = n where id = pid;
end $$;

-- Anlegen, umbenennen und loeschen duerfen nur Gruppen-Admins (Louis, 16.12.). Beim Loeschen gehen ihre Zeiten mit.
create function public.delete_guest(pid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare g public.profiles;
begin
  select * into g from public.profiles where id = pid;
  if g.guest_of is null then raise exception 'guest_invalid'; end if;
  if not public.is_group_member(g.guest_of) then raise exception 'not_group_member'; end if;
  if not public.is_group_admin(g.guest_of) then raise exception 'not_group_admin'; end if;
  if exists (select 1 from public.relays where pid = any (runners)) then raise exception 'guest_in_relay'; end if;
  delete from public.profiles where id = pid;
end $$;

create function public.guest_code(pid uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare gid uuid;
begin
  select guest_of into gid from public.profiles where id = pid;
  if gid is null then raise exception 'guest_invalid'; end if;
  if not public.is_member() or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  return (select code from public.guest_codes where profile_id = pid);
end $$;

------------------------------------------------------------------------------------------------
-- Uebernehmen
------------------------------------------------------------------------------------------------

-- Person zum Code (oder null)
create function public.guest_by_code(c text) returns public.profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.guest_codes k join public.profiles p on p.id = k.profile_id
  where public.norm_key(c) <> '' and public.norm_key(k.code) = public.norm_key(c)
$$;

-- Alle Daten der Person auf den Account uid uebertragen und die Person loeschen
create function public.merge_guest(pid uuid, uid uuid) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid;
begin
  select guest_of into gid from public.profiles where id = pid for update;
  if gid is null then raise exception 'guest_code_invalid'; end if;
  if exists (select 1 from public.relays where pid = any (runners) and uid = any (runners)) then
    raise exception 'claim_conflict';
  end if;
  update public.runs set user_id = uid where user_id = pid;
  update public.relays set runners = array_replace(runners, pid, uid) where pid = any (runners);
  insert into public.group_members (group_id, user_id, joined_at)
    select group_id, uid, joined_at from public.group_members where group_id = gid and user_id = pid
    on conflict do nothing;
  delete from public.profiles where id = pid;
  return gid;
end $$;

-- Bestehender Account uebernimmt eine Person ohne Account. Gibt die Gruppe zurueck.
create function public.claim_guest(code text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare g public.profiles;
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  g := public.guest_by_code(code);
  if g.id is null then raise exception 'guest_code_invalid'; end if;
  return public.merge_guest(g.id, auth.uid());
end $$;

-- Registrieren geht jetzt auch mit einem Personen-Code. Leerer Name = Name aus der Gruppe.
create or replace function public.check_registration(invite text, wanted_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare g public.profiles; n text := btrim(coalesce(wanted_name, ''));
begin
  g := public.guest_by_code(invite);
  if g.id is not null then
    if n = '' then n := g.name; end if;
  elsif public.norm_key(invite) = '' or not exists (
    select 1 from public.invite_keys where public.norm_key(key) = public.norm_key(invite) and redeemed_by is null
  ) then
    return 'invite_invalid';
  end if;
  if char_length(n) not between 2 and 24 then return 'name_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n) and guest_of is null) then return 'name_taken'; end if;
  return 'ok';
end $$;

create or replace function public.redeem_invite(invite text, wanted_name text) returns public.profiles
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text;
  n text := btrim(coalesce(wanted_name, ''));
  g public.profiles;
  first_user boolean;
  p public.profiles;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = uid) then raise exception 'already_registered'; end if;
  if public.norm_key(invite) = '' then raise exception 'invite_invalid'; end if;
  g := public.guest_by_code(invite);
  if g.id is null then
    select key into k from public.invite_keys
      where public.norm_key(key) = public.norm_key(invite) and redeemed_by is null
      limit 1 for update;
    if k is null then raise exception 'invite_invalid'; end if;
  elsif n = '' then
    n := g.name;
  end if;
  if char_length(n) not between 2 and 24 then raise exception 'name_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n) and guest_of is null) then raise exception 'name_taken'; end if;
  first_user := not exists (select 1 from public.profiles where guest_of is null);
  insert into public.profiles (id, name, is_admin) values (uid, n, first_user) returning * into p;
  if g.id is null then
    update public.invite_keys set redeemed_by = uid, redeemed_at = now() where key = k;
  else
    perform public.merge_guest(g.id, uid);
  end if;
  return p;
end $$;

-- Eigener Name: nur unter echten Accounts eindeutig
create or replace function public.set_my_name(new_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare n text := btrim(coalesce(new_name, ''));
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  if char_length(n) not between 2 and 24 then raise exception 'name_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n) and id <> auth.uid() and guest_of is null) then raise exception 'name_taken'; end if;
  update public.profiles set name = n where id = auth.uid();
end $$;

-- Gruppe verlassen: Personen ohne Account zaehlen nicht als verbleibende Mitglieder und werden nie Admin
create or replace function public.leave_group(gid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare was_admin boolean;
begin
  delete from public.group_members where group_id = gid and user_id = auth.uid()
    returning role = 'admin' into was_admin;
  if not found then return; end if;
  if not exists (select 1 from public.group_members m join public.profiles p on p.id = m.user_id
                 where m.group_id = gid and p.guest_of is null) then
    delete from public.groups where id = gid;
  elsif was_admin and not exists (select 1 from public.group_members where group_id = gid and role = 'admin') then
    update public.group_members set role = 'admin'
      where (group_id, user_id) = (select m.group_id, m.user_id from public.group_members m join public.profiles p on p.id = m.user_id
                                   where m.group_id = gid and p.guest_of is null order by m.joined_at limit 1);
  end if;
end $$;

------------------------------------------------------------------------------------------------
-- Rechte
------------------------------------------------------------------------------------------------

revoke execute on function public.on_auth_user_deleted(), public.guest_name_free(uuid, text, uuid),
  public.guest_by_code(text), public.merge_guest(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.add_guest(uuid, text), public.rename_guest(uuid, text), public.delete_guest(uuid),
  public.guest_code(uuid), public.claim_guest(text) from public, anon;
grant execute on function public.add_guest(uuid, text), public.rename_guest(uuid, text), public.delete_guest(uuid),
  public.guest_code(uuid), public.claim_guest(text) to authenticated;
grant select (guest_of, created_by) on public.profiles to authenticated;

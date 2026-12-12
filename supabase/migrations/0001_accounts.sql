-- Ticket 02: Accounts per Einladungs-Key
-- Im Supabase-Dashboard unter SQL Editor einfuegen und ausfuehren.
-- Die letzte Zeile gibt den ersten Einladungs-Key aus: damit registriert sich Louis als Admin.

-- Profile: ein Eintrag pro Nutzer, Name eindeutig (Gross/Klein egal)
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 24 and name = btrim(name)),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_name_unique on public.profiles (lower(name));

-- Einladungs-Keys: jeder Key ist genau einmal einloesbar
create table public.invite_keys (
  key text primary key,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_by uuid references public.profiles (id) on delete set null,
  redeemed_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.invite_keys enable row level security;

-- Hilfsfunktionen (security definer, damit RLS sie nicht blockiert)
create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- Zufaelliger Key wie INV-7K2M-QX9P, ohne verwechselbare Zeichen
create function public.random_key(prefix text) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := uuid_send(gen_random_uuid());
  out text := '';
begin
  for i in 0..7 loop
    if i = 4 then out := out || '-'; end if;
    out := out || substr(alphabet, get_byte(b, i) % 32 + 1, 1);
  end loop;
  return prefix || '-' || out;
end $$;

-- Lesen: nur wer ein Profil hat, sieht die anderen Profile
create policy "Mitglieder sehen Profile" on public.profiles
  for select to authenticated using (public.is_member());
-- Eigenen Namen aendern
create policy "Eigenes Profil aendern" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Keys sieht nur der Admin
create policy "Admin sieht Keys" on public.invite_keys
  for select to authenticated using (public.is_admin());

-- is_admin darf man nicht selbst setzen
revoke update on public.profiles from authenticated, anon;
grant update (name) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;
revoke insert, update, delete on public.invite_keys from authenticated, anon;

-- Vor der Registrierung pruefen, ob Key und Name passen
create function public.check_registration(invite text, wanted_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.invite_keys where key = upper(btrim(invite)) and redeemed_by is null) then
    return 'invite_invalid';
  end if;
  if char_length(btrim(wanted_name)) not between 2 and 24 then
    return 'name_invalid';
  end if;
  if exists (select 1 from public.profiles where lower(name) = lower(btrim(wanted_name))) then
    return 'name_taken';
  end if;
  return 'ok';
end $$;

-- Key einloesen und Profil anlegen. Der allererste Nutzer wird Admin.
create function public.redeem_invite(invite text, wanted_name text) returns public.profiles
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text := upper(btrim(invite));
  n text := btrim(wanted_name);
  first_user boolean;
  p public.profiles;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = uid) then raise exception 'already_registered'; end if;
  perform 1 from public.invite_keys where key = k and redeemed_by is null for update;
  if not found then raise exception 'invite_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n)) then raise exception 'name_taken'; end if;
  first_user := not exists (select 1 from public.profiles);
  insert into public.profiles (id, name, is_admin) values (uid, n, first_user) returning * into p;
  update public.invite_keys set redeemed_by = uid, redeemed_at = now() where key = k;
  return p;
end $$;

-- Admin erzeugt neue Einladungs-Keys
create function public.create_invite() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare k text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  k := public.random_key('INV');
  insert into public.invite_keys (key, created_by) values (k, auth.uid());
  return k;
end $$;

revoke execute on function public.random_key(text) from public, anon, authenticated;
revoke execute on all functions in schema public from anon;
grant execute on function public.check_registration(text, text) to anon, authenticated;
grant execute on function public.redeem_invite(text, text) to authenticated;
grant execute on function public.create_invite() to authenticated;

-- Erster Key fuer Louis
insert into public.invite_keys (key) values (public.random_key('INV')) returning key as erster_einladungs_key;

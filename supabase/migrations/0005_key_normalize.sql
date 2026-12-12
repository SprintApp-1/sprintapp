-- Ticket 10: Einladungs-Key tolerant pruefen
-- Im Supabase SQL Editor ausfuehren, nach 0004_runs.sql.
-- Leerzeichen, Bindestriche und Kleinschreibung beim Key sind egal: "inv 7k2m qx9p" = "INV-7K2M-QX9P".

create function public.norm_key(k text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(k, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create index invite_keys_norm on public.invite_keys (public.norm_key(key));

create or replace function public.check_registration(invite text, wanted_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.norm_key(invite) = '' or not exists (
    select 1 from public.invite_keys where public.norm_key(key) = public.norm_key(invite) and redeemed_by is null
  ) then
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

create or replace function public.redeem_invite(invite text, wanted_name text) returns public.profiles
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text;
  n text := btrim(wanted_name);
  first_user boolean;
  p public.profiles;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = uid) then raise exception 'already_registered'; end if;
  if public.norm_key(invite) = '' then raise exception 'invite_invalid'; end if;
  select key into k from public.invite_keys
    where public.norm_key(key) = public.norm_key(invite) and redeemed_by is null
    limit 1 for update;
  if k is null then raise exception 'invite_invalid'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(n)) then raise exception 'name_taken'; end if;
  first_user := not exists (select 1 from public.profiles);
  insert into public.profiles (id, name, is_admin) values (uid, n, first_user) returning * into p;
  update public.invite_keys set redeemed_by = uid, redeemed_at = now() where key = k;
  return p;
end $$;

revoke execute on function public.norm_key(text) from public, anon;
grant execute on function public.norm_key(text) to authenticated;

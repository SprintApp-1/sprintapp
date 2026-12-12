-- Ticket 03: Gruppen
-- Im Supabase SQL Editor ausfuehren, nach 0001_accounts.sql.

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40 and name = btrim(name)),
  join_code text not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user on public.group_members (user_id);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

create function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid())
$$;

-- Sehen: nur eigene Gruppen und deren Mitglieder
create policy "Mitglieder sehen Gruppe" on public.groups
  for select to authenticated using (public.is_group_member(id));
create policy "Mitglieder sehen Mitglieder" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));

-- Schreiben nur ueber die Funktionen unten
revoke insert, update, delete on public.groups, public.group_members from anon, authenticated;

create function public.create_group(group_name text) returns public.groups
language plpgsql volatile security definer set search_path = '' as $$
declare g public.groups;
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  if char_length(btrim(group_name)) not between 2 and 40 then raise exception 'group_name_invalid'; end if;
  insert into public.groups (name, join_code, created_by)
    values (btrim(group_name), public.random_key('GRP'), auth.uid()) returning * into g;
  insert into public.group_members (group_id, user_id, role) values (g.id, auth.uid(), 'admin');
  return g;
end $$;

create function public.join_group(code text) returns public.groups
language plpgsql volatile security definer set search_path = '' as $$
declare g public.groups;
begin
  if not public.is_member() then raise exception 'not_registered'; end if;
  select * into g from public.groups where join_code = upper(btrim(code));
  if not found then raise exception 'group_code_invalid'; end if;
  insert into public.group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- Verlassen. Letztes Mitglied loescht die Gruppe, sonst rueckt beim Admin-Abgang das aelteste Mitglied nach.
create function public.leave_group(gid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare was_admin boolean;
begin
  delete from public.group_members where group_id = gid and user_id = auth.uid()
    returning role = 'admin' into was_admin;
  if not found then return; end if;
  if not exists (select 1 from public.group_members where group_id = gid) then
    delete from public.groups where id = gid;
  elsif was_admin and not exists (select 1 from public.group_members where group_id = gid and role = 'admin') then
    update public.group_members set role = 'admin'
      where (group_id, user_id) = (select group_id, user_id from public.group_members where group_id = gid order by joined_at limit 1);
  end if;
end $$;

-- Gruppen-Admin aendert den Namen
create function public.rename_group(gid uuid, group_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid() and role = 'admin') then
    raise exception 'not_group_admin';
  end if;
  if char_length(btrim(group_name)) not between 2 and 40 then raise exception 'group_name_invalid'; end if;
  update public.groups set name = btrim(group_name) where id = gid;
end $$;

revoke execute on function public.create_group(text), public.join_group(text), public.leave_group(uuid), public.rename_group(uuid, text) from public, anon;
grant execute on function public.create_group(text), public.join_group(text), public.leave_group(uuid), public.rename_group(uuid, text) to authenticated;

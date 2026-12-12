-- Ticket 19: Schuhwerk (optional)
-- Im Supabase SQL Editor ausfuehren, nach 0006_runs_edit.sql.
-- Eigene Schuhe (Art + Modell) und pro Zeit die Art und optional das Modell.

create table public.shoes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('running', 'sport', 'spikes')),
  model text check (model is null or char_length(model) between 1 and 60),
  retired boolean not null default false,
  created_at timestamptz not null default now()
);
create index shoes_owner on public.shoes (owner);

-- Teilen der Nutzer a und b eine Gruppe?
create function public.shares_group(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select a = b or exists (
    select 1 from public.group_members x join public.group_members y on x.group_id = y.group_id
    where x.user_id = a and y.user_id = b
  )
$$;

alter table public.shoes enable row level security;
create policy "Schuhe sehen" on public.shoes
  for select to authenticated using (public.shares_group(auth.uid(), owner));
create policy "Eigene Schuhe anlegen" on public.shoes
  for insert to authenticated with check (owner = auth.uid());
create policy "Eigene Schuhe aendern" on public.shoes
  for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
revoke delete on public.shoes from anon, authenticated;
revoke all on public.shoes from anon;
grant select, insert, update (kind, model, retired) on public.shoes to authenticated;

alter table public.runs
  add column shoe_kind text check (shoe_kind in ('running', 'sport', 'spikes')),
  add column shoe_id uuid references public.shoes (id) on delete set null;

-- Schuhe zu einer Zeit pruefen: Modell muss dem Laeufer gehoeren, die Art kommt dann vom Modell
create function public.shoe_for(runner uuid, k text, sid uuid, out o_kind text, out o_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  o_kind := null; o_id := null;
  if sid is not null then
    select s.kind, s.id into o_kind, o_id from public.shoes s where s.id = sid and s.owner = runner;
    if o_id is not null then return; end if;
  end if;
  if k in ('running', 'sport', 'spikes') then o_kind := k; end if;
end $$;

-- save_runs: items duerfen zusaetzlich shoe_kind und shoe_id haben
create or replace function public.save_runs(sid uuid, items jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  gid uuid;
  it jsonb;
  n integer := 0;
  sk text; si uuid;
begin
  select group_id into gid from public.sessions where id = sid;
  if gid is null or not public.is_group_member(gid) then raise exception 'not_group_member'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then raise exception 'runs_invalid'; end if;
  for it in select * from jsonb_array_elements(items) loop
    if not exists (select 1 from public.group_members where group_id = gid and user_id = (it->>'user_id')::uuid) then
      raise exception 'runner_not_in_group';
    end if;
    if (it->>'time')::numeric <= 0 or (it->>'time')::numeric >= 1000 then raise exception 'runs_invalid'; end if;
    select o_kind, o_id into sk, si from public.shoe_for((it->>'user_id')::uuid, it->>'shoe_kind', nullif(it->>'shoe_id', '')::uuid);
    insert into public.runs (session_id, user_id, time, recorded_by, shoe_kind, shoe_id)
      values (sid, (it->>'user_id')::uuid, round((it->>'time')::numeric, 2), auth.uid(), sk, si);
    n := n + 1;
  end loop;
  return n;
end $$;

drop function public.update_run(uuid, numeric, uuid);
create function public.update_run(rid uuid, new_time numeric, new_user uuid, new_kind text default null, new_shoe uuid default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid; sk text; si uuid;
begin
  if not public.can_edit_run(rid) then raise exception 'not_allowed'; end if;
  if new_time is null or new_time <= 0 or new_time >= 1000 then raise exception 'runs_invalid'; end if;
  select s.group_id into gid from public.runs r join public.sessions s on s.id = r.session_id where r.id = rid;
  if not exists (select 1 from public.group_members where group_id = gid and user_id = new_user) then
    raise exception 'runner_not_in_group';
  end if;
  select o_kind, o_id into sk, si from public.shoe_for(new_user, new_kind, new_shoe);
  update public.runs set
      edited_at = case when time <> round(new_time, 2) or user_id <> new_user then now() else edited_at end,
      edited_by = case when time <> round(new_time, 2) or user_id <> new_user then auth.uid() else edited_by end,
      time = round(new_time, 2), user_id = new_user, shoe_kind = sk, shoe_id = si
    where id = rid;
end $$;

drop function public.add_run(uuid, numeric, uuid);
create function public.add_run(sid uuid, new_time numeric, new_user uuid, new_kind text default null, new_shoe uuid default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare gid uuid; rid uuid; sk text; si uuid;
begin
  if not public.can_edit_session(sid) then raise exception 'not_allowed'; end if;
  if new_time is null or new_time <= 0 or new_time >= 1000 then raise exception 'runs_invalid'; end if;
  select group_id into gid from public.sessions where id = sid;
  if not exists (select 1 from public.group_members where group_id = gid and user_id = new_user) then
    raise exception 'runner_not_in_group';
  end if;
  select o_kind, o_id into sk, si from public.shoe_for(new_user, new_kind, new_shoe);
  insert into public.runs (session_id, user_id, time, recorded_by, edited_at, edited_by, shoe_kind, shoe_id)
    values (sid, new_user, round(new_time, 2), auth.uid(), now(), auth.uid(), sk, si)
    returning id into rid;
  return rid;
end $$;

revoke execute on function public.shares_group(uuid, uuid), public.shoe_for(uuid, text, uuid),
  public.update_run(uuid, numeric, uuid, text, uuid), public.add_run(uuid, numeric, uuid, text, uuid) from public, anon;
revoke execute on function public.shoe_for(uuid, text, uuid) from authenticated;
grant execute on function public.shares_group(uuid, uuid),
  public.update_run(uuid, numeric, uuid, text, uuid), public.add_run(uuid, numeric, uuid, text, uuid) to authenticated;

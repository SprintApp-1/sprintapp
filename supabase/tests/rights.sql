-- Rechte und Pruefungen mit verschiedenen Nutzern. Bricht beim ersten Fehler ab.
-- Anna: App-Admin und Admin von Gruppe A. Ben: Mitglied, spaeter ehemalig. Cem: nur in Gruppe C. Xaver: angemeldet ohne Profil.
\set a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set b '\'aaaaaaaa-0000-4000-8000-000000000002\''
\set c '\'aaaaaaaa-0000-4000-8000-000000000003\''
\set x '\'aaaaaaaa-0000-4000-8000-000000000009\''

create schema t;
grant usage on schema t to anon, authenticated;
-- erwartet, dass der Befehl mit genau dieser Meldung (Anfang) scheitert
create function t.fails(cmd text, msg text) returns void language plpgsql as $$
begin
  begin execute cmd; exception when others then
    if sqlerrm like msg || '%' then return; end if;
    raise exception 'falscher Fehler bei [%]: %', cmd, sqlerrm;
  end;
  raise exception 'haette scheitern muessen: %', cmd;
end $$;
create function t.eq(got bigint, want bigint, what text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception '%: % statt %', what, got, want; end if; end $$;
create function t.ok(v boolean, what text) returns void language plpgsql as $$
begin if v is not true then raise exception 'nicht erfuellt: %', what; end if; end $$;
create function t.login(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;

insert into auth.users values (:a), (:b), (:c), (:x);
insert into public.invite_keys (key) values ('INV-AAAA-AAA2'), ('INV-AAAA-AAA3'), ('INV-AAAA-AAA4');

set role authenticated;
select t.login(:a); select public.redeem_invite('INV-AAAA-AAA2', 'Anna');
select id as g, join_code as code from public.create_group('Gruppe A') \gset
select id as s from public.create_session(:'g', 100) \gset
select id as r from public.create_session(:'g', 400, null, 'relay') \gset
select t.login(:b); select public.redeem_invite('INV-AAAA-AAA3', 'Ben'); select public.join_group(:'code');
select t.login(:c); select public.redeem_invite('INV-AAAA-AAA4', 'Cem');
select id as gc from public.create_group('Gruppe C') \gset

-- ---------- Speichern genau einmal ----------
select t.login(:b);
\set items 'jsonb_build_array(jsonb_build_object(\'user_id\', ' :a ', \'time\', 12.5), jsonb_build_object(\'user_id\', ' :b ', \'time\', 13))'
select t.eq(public.save_runs(:'s', :items, '10000000-0000-4000-8000-000000000001'), 2, 'erstes Speichern');
select t.eq(public.save_runs(:'s', :items, '10000000-0000-4000-8000-000000000001'), 2, 'Wiederholung meldet Erfolg');
select t.eq((select count(*) from public.runs where session_id = :'s'), 2, 'Zeiten nach Wiederholung');
select public.save_runs(:'s', :items);
select t.eq((select count(*) from public.runs where session_id = :'s'), 4, 'alte App ohne Kennung geht weiter');
-- abgelehntes Paket verbraucht die Kennung nicht
select t.fails(format('select public.save_runs(%L, %L, %L)', :'s', jsonb_build_array(jsonb_build_object('user_id', :c, 'time', 12)), '10000000-0000-4000-8000-000000000002'), 'runner_not_in_group');
select t.eq(public.save_runs(:'s', :items, '10000000-0000-4000-8000-000000000002'), 2, 'nach Ablehnung mit gleicher Kennung');
select t.eq((select count(*) from public.runs where session_id = :'s'), 6, 'korrigiertes Paket ist da');
-- fremde Kennung
select t.login(:a);
select t.fails(format('select public.save_runs(%L, %L, %L)', :'s', :items, '10000000-0000-4000-8000-000000000001'), 'batch_invalid');
-- Zeitpunkt: Zukunft und vor der Session gelten nicht
select public.save_runs(:'s', :items, '10000000-0000-4000-8000-000000000003', now() + interval '3 days');
select public.save_runs(:'s', :items, '10000000-0000-4000-8000-000000000004', now() - interval '3 days');
select t.ok((select bool_and(r.created_at between s.created_at and now()) from public.runs r join public.sessions s on s.id = r.session_id), 'Zeitpunkte sinnvoll');
select public.add_run(:'s', 11, :a, null, null, '10000000-0000-4000-8000-000000000005');
select public.add_run(:'s', 11, :a, null, null, '10000000-0000-4000-8000-000000000005');
select t.eq((select count(*) from public.runs where time = 11), 1, 'Nachtragen genau einmal');

-- Staffel
reset role;
insert into public.profiles (id, name, guest_of) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Gast 1', :'g'), ('aaaaaaaa-0000-4000-8000-0000000000a2', 'Gast 2', :'g');
insert into public.group_members (group_id, user_id) values (:'g', 'aaaaaaaa-0000-4000-8000-0000000000a1'), (:'g', 'aaaaaaaa-0000-4000-8000-0000000000a2');
set role authenticated;
\set rs 'array[' :a ', ' :b ', \'aaaaaaaa-0000-4000-8000-0000000000a1\', \'aaaaaaaa-0000-4000-8000-0000000000a2\']::uuid[]'
select public.save_relay(:'r', :rs, 55.5, null, '10000000-0000-4000-8000-000000000006');
select public.save_relay(:'r', :rs, 55.5, null, '10000000-0000-4000-8000-000000000006');
select t.eq((select count(*) from public.relays), 1, 'Staffel genau einmal');

-- ---------- Wetter und Koordinaten ----------
\set w '\'{"temp":4,"wind":12,"windDir":200,"precip":0,"code":3,"rain3h":0,"src":"live","boese":"x"}\'::jsonb'
select public.set_session_weather(:'s', 'Platz', 51.9, 8.6, :w);
select t.ok((select weather ? 'temp' and not weather ? 'boese' and weather->>'src' = 'live' from public.sessions where id = :'s'), 'nur bekannte Felder');
select public.set_session_weather(:'s', 'Platz', null, null, null, 'dry');
select t.fails(format('select public.set_session_weather(%L, null, null, null, %L)', :'s', '{"temp":"warm","wind":1,"windDir":1,"precip":0,"code":1}'), 'weather_invalid');
select t.fails(format('select public.set_session_weather(%L, null, null, null, %L)', :'s', '{"temp":4000,"wind":1,"windDir":1,"precip":0,"code":1}'), 'weather_invalid');
select t.fails(format('select public.set_session_weather(%L, null, 999, 8, null)', :'s'), 'place_invalid');
select t.fails(format('select public.set_session_weather(%L, null, ''NaN'', 8, null)', :'s'), 'place_invalid');
select t.fails(format('select public.set_session_weather(%L, null, 50, null, null)', :'s'), 'place_invalid');

-- ---------- Offline-Upload ----------
select t.login(:b);
\set one 'jsonb_build_array(jsonb_build_object(\'user_id\', ' :b ', \'time\', 14))'
select public.upload_offline_session('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000b1', :'g', 100, now(), null, 'x', 999, 1, '{"temp":"x"}', null, :one) as so \gset
select public.upload_offline_session('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000b1', :'g', 100, now(), null, 'x', 999, 1, '{"temp":"x"}', null, :one);
select t.eq((select count(*) from public.runs where session_id = :'so'), 1, 'Offline-Paket genau einmal');
select t.ok((select weather is null and lat is null from public.sessions where id = :'so'), 'unbrauchbares Wetter faellt weg, Zeiten bleiben');

-- ---------- Sichtbarkeit ----------
select t.eq((select count(*) from public.profiles), 4, 'Ben sieht Gruppe A mit Gaesten, nicht Cem');
select t.login(:a);
select t.eq((select count(*) from public.profiles), 5, 'App-Admin sieht alle Accounts');
select t.login(:c);
select t.eq((select count(*) from public.profiles), 1, 'Cem sieht nur sich');
select t.eq((select count(*) from public.sessions) + (select count(*) from public.runs) + (select count(*) from public.relays) + (select count(*) from public.invite_keys), 0, 'Cem sieht nichts aus A');
select t.fails(format('select public.save_runs(%L, %L)', :'s', :one), 'not_group_member');
select t.fails(format('select public.set_session_weather(%L, null, null, null, null)', :'s'), 'not_allowed');

-- ---------- Realtime-Kanal ----------
select set_config('realtime.topic', 'sprint-' || :'s', false);
select t.fails('insert into realtime.messages (topic, extension) values (''x'', ''broadcast'')', 'new row violates row-level security');
select t.login(:b);
insert into realtime.messages (topic, extension) values ('x', 'broadcast'), ('x', 'presence');
select t.eq((select count(*) from realtime.messages), 2, 'Mitglied empfaengt');
select t.fails('insert into realtime.messages (topic, extension) values (''x'', ''postgres_changes'')', 'new row violates row-level security');
select t.login(:c);
select t.eq((select count(*) from realtime.messages), 0, 'Fremder empfaengt nichts');
select t.login(:b);
select set_config('realtime.topic', 'sprint-kein-uuid', false);
select t.eq((select count(*) from realtime.messages), 0, 'falscher Kanalname');

-- ---------- Ehemaliges Mitglied ----------
select id as gb from public.create_group('Gruppe B') \gset
select public.leave_group(:'g');
select t.fails(format('select public.upload_offline_session(''20000000-0000-4000-8000-000000000001'', ''20000000-0000-4000-8000-0000000000b2'', %L, 100, now(), null, ''x'', null, null, null, null, %L)', :'gb', :one), 'offline_invalid');
select t.fails(format('select public.upload_offline_session(''20000000-0000-4000-8000-000000000001'', ''20000000-0000-4000-8000-0000000000b2'', %L, 100, now(), null, ''x'', null, null, null, null, %L)', :'g', :one), 'not_group_member');
select t.fails(format('select public.save_runs(%L, %L)', :'s', :one), 'not_group_member');
select t.eq((select count(*) from public.sessions) + (select count(*) from public.runs), 0, 'Ehemaliger sieht nichts mehr');
select t.eq((select count(*) from public.profiles), 1, 'Ehemaliger sieht nur sich');
select set_config('realtime.topic', 'sprint-' || :'s', false);
select t.eq((select count(*) from realtime.messages), 0, 'Ehemaliger empfaengt nichts');

-- ---------- Angemeldet ohne Profil und gar nicht angemeldet ----------
select t.login(:x);
select t.eq((select count(*) from public.profiles) + (select count(*) from public.groups) + (select count(*) from public.runs) + (select count(*) from public.arenas), 0, 'ohne Profil nichts sichtbar');
select t.fails('select public.create_group(''hack'')', 'not_registered');
select t.fails('select public.shares_group(' || quote_literal(:a) || ',' || quote_literal(:b) || ')', 'permission denied');
select t.fails('select * from public.save_batches', 'permission denied');
select t.fails('select public.claim_batch(null, null)', 'permission denied');
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select t.eq((select count(*) from public.profiles) + (select count(*) from public.runs), 0, 'anonym nichts sichtbar');
select t.fails('select public.create_invite()', 'permission denied');
select t.fails('select public.save_runs(null, null)', 'permission denied');
select t.ok(public.check_registration('INV-XXXX-XXXX', 'Neu') = 'invite_invalid', 'Registrierung pruefbar');
reset role;

-- ---------- Rechte allgemein ----------
select t.eq((select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 0, 'RLS auf allen Tabellen');
select t.eq((select count(*) from pg_class c, unnest(array['anon', 'authenticated']) r, unnest(array['TRUNCATE', 'TRIGGER', 'REFERENCES']) p
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege(r, c.oid, p)), 0, 'keine unnoetigen Tabellenrechte');
select t.eq((select count(*) from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')), 1, 'anonym nur check_registration');

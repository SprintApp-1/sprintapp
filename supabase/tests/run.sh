#!/bin/sh
# Alle Migrationen und die Rechte-Tests auf einem frischen lokalen Postgres ausfuehren.
# Aufruf: supabase/tests/run.sh   (braucht einen laufenden Server; Verbindung ueber PGHOST, PGPORT, PGUSER)
# Legt die Datenbank sprintapp_test neu an, sonst wird nichts angefasst.
set -e
cd "$(dirname "$0")/.."
psql -q -d postgres -c 'drop database if exists sprintapp_test' -c 'create database sprintapp_test'
for r in anon authenticated service_role; do psql -q -d postgres -c "drop role if exists $r"; done
P="psql -q -X -v ON_ERROR_STOP=1 -d sprintapp_test"
$P -f tests/stub.sql
for f in migrations/*.sql; do $P -f "$f" >/dev/null || { echo "Fehler in $f"; exit 1; }; done
$P -o /dev/null -f tests/rights.sql && echo "SQL-Tests ok"

#!/bin/sh
# Monta do zero o banco de teste "docupdate_teste" a partir das migrações do repositório.
# Uso (numa máquina com PostgreSQL 16): sh testes/banco/montar.sh
set -e
cd "$(dirname "$0")"
DB=${DB:-docupdate_teste}
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f 00_simula_supabase.sql
for f in ../../supabase/migrations/*.sql; do
  if grep -q "add value 'operador'" "$f"; then
    # alter type ... add value não pode rodar dentro de transação junto com o resto
    psql -q -v ON_ERROR_STOP=1 -d $DB -c "alter type public.papel add value if not exists 'operador'"
    grep -v "add value 'operador'" "$f" | psql -q -v ON_ERROR_STOP=1 -d $DB -1 -f - > /dev/null
  else
    psql -q -v ON_ERROR_STOP=1 -d $DB -1 -f "$f" > /dev/null
  fi
  echo "ok  $(basename "$f")"
done
psql -q -v ON_ERROR_STOP=1 -d $DB -f 02_grants_feitos_a_mao.sql
echo "Banco $DB montado."

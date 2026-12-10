#!/bin/sh
# Monta do zero o banco de teste "docupdate_teste" a partir das migrações do repositório.
# Uso (numa máquina com PostgreSQL 16): sh testes/banco/montar.sh
set -e
cd "$(dirname "$0")"
DB=${DB:-docupdate_teste}
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f 00_simula_supabase.sql
# Os grants feitos à mão no banco real (09/12) vieram antes das migrações de 10/12 em diante,
# que revogam parte deles; por isso entram neste ponto e não no fim.
CONCEDIDO=
for f in ../../supabase/migrations/*.sql; do
  if [ -z "$CONCEDIDO" ] && [ "$(basename "$f")" \> "20261210" ]; then
    psql -q -v ON_ERROR_STOP=1 -d $DB -f 02_grants_feitos_a_mao.sql
    CONCEDIDO=1
  fi
  if grep -q "add value 'operador'" "$f"; then
    # alter type ... add value não pode rodar dentro de transação junto com o resto
    psql -q -v ON_ERROR_STOP=1 -d $DB -c "alter type public.papel add value if not exists 'operador'"
    grep -v "add value 'operador'" "$f" | psql -q -v ON_ERROR_STOP=1 -d $DB -1 -f - > /dev/null
  else
    psql -q -v ON_ERROR_STOP=1 -d $DB -1 -f "$f" > /dev/null
  fi
  echo "ok  $(basename "$f")"
done
[ -n "$CONCEDIDO" ] || psql -q -v ON_ERROR_STOP=1 -d $DB -f 02_grants_feitos_a_mao.sql
echo "Banco $DB montado."

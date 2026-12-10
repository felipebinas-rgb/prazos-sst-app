#!/bin/sh
# Monta o banco de teste do zero e roda a bateria de testes das regras de acesso.
# Uso: sh testes/banco/rodar.sh   (precisa de PostgreSQL 16 e permissão para criar banco)
set -e
cd "$(dirname "$0")"
sh montar.sh > /dev/null
psql -q -d ${DB:-docupdate_teste} -f testes.sql

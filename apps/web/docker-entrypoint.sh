#!/bin/sh
set -e
echo "[frota] aplicando migrações do banco..."
prisma migrate deploy --schema ./prisma/schema.prisma
echo "[frota] iniciando servidor na porta ${PORT:-3000}"
exec node server.js

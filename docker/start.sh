#!/bin/sh
set -eu

password=$(node -p 'encodeURIComponent(process.env.POSTGRES_PASSWORD)')
export DATABASE_URL="postgresql://lio:${password}@db:5432/lio"
unset POSTGRES_PASSWORD password

npm run db:migrate
exec npm run dev -- --host 0.0.0.0 --strictPort

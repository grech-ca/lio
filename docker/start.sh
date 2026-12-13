#!/bin/sh
set -eu

password=$(node -p 'encodeURIComponent(process.env.POSTGRES_PASSWORD)')
export DATABASE_URL="postgresql://lio:${password}@db:5432/lio"
unset POSTGRES_PASSWORD password

export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$(node -p "require('node:crypto').randomBytes(32).toString('hex')")}"
npm run db:migrate
if [ -n "${LIO_DEMO_PASSWORD:-}" ]; then npm run db:seed; fi
exec npm run dev -- --host 0.0.0.0 --strictPort

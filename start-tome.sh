#!/bin/sh
# Linux: run ./start-tome.sh to start Tome.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Tome needs Node.js 20 or newer (free): https://nodejs.org/ or your package manager."
  exit 1
fi
exec node scripts/start.mjs

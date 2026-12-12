#!/bin/bash
# Mac: double-click to start Tome.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  Tome needs Node.js, which is free. Opening nodejs.org:"
  echo "  download the LTS version, install it, then double-click \"Start Tome\" again."
  echo
  open https://nodejs.org/
  read -r -p "  Press Enter to close." _
  exit 1
fi
node scripts/start.mjs || read -r -p "  Press Enter to close." _

#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 20 or newer from https://nodejs.org/ to host Adventure Frame." >&2
  exit 1
fi
exec node server/index.mjs "$@"

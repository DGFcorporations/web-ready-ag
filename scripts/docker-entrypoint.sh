#!/bin/sh
set -e

# Generate and persist a session secret when none is given, so a first run has
# a unique secret and sessions survive a container restart.
if [ -z "$SESSION_SECRET" ]; then
  secret_file="${SESSION_SECRET_FILE:-/app/data/session-secret}"
  if [ -f "$secret_file" ]; then
    SESSION_SECRET="$(cat "$secret_file")"
  else
    SESSION_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
    mkdir -p "$(dirname "$secret_file")"
    printf '%s' "$SESSION_SECRET" > "$secret_file"
    chmod 600 "$secret_file"
  fi
  export SESSION_SECRET
fi

exec "$@"

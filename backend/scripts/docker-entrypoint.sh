#!/bin/sh
set -eu
# Fly release machines have no volume; only the API process needs it.
if [ "$1" = "node" ] && [ "${2:-}" = "dist/server.js" ]; then
  mkdir -p /data/private-uploads/temp /data/private-uploads/evidence
  chown -R node:node /data/private-uploads
fi
exec gosu node "$@"

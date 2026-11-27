#!/bin/sh
# Fails the build if the App Check debug token (name or value) ended up in dist/.
T=$(grep -hs '^VITE_APPCHECK_DEBUG_TOKEN=' .env.local .env.development.local | cut -d= -f2 | head -1)
if grep -rq VITE_APPCHECK_DEBUG_TOKEN dist || { [ -n "$T" ] && grep -rqF "$T" dist; }; then
  echo "App Check debug token leaked into dist" >&2
  exit 1
fi

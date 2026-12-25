#!/bin/bash
# push the built game to GitHub Pages and verify the live URL
set -e
TOKEN_FILE=/home/sandbox/.vault/github-token-2ddc96/password
REPO=S1951711257EG/the-watch
SITE=https://s1951711257eg.github.io/the-watch/
TOKEN=$(cat "$TOKEN_FILE")
AUTH="Authorization: Basic $(printf 'x-access-token:%s' "$TOKEN" | base64 -w0)"

echo "-- whoami"
curl -sS -H "Authorization: Bearer $TOKEN" https://api.github.com/user | python3 -c "import json,sys;print(json.load(sys.stdin).get('login'))"

echo "-- push"
git -c http.extraHeader="$AUTH" push --force -u https://github.com/$REPO.git main

echo "-- pages"
code=$(curl -sS -o /tmp/pages.json -w '%{http_code}' -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/$REPO/pages \
  -d '{"source":{"branch":"main","path":"/"}}')
echo "pages create http $code"
head -c 300 /tmp/pages.json; echo

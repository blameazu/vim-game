#!/bin/bash
# Puts the Firefox that Playwright tests with into a browsers folder, in a cloud container where
# Playwright's own download host is blocked. Source: Microsoft's official Playwright image.
# Usage: get-firefox.sh <repo folder> <browsers folder>
set -euo pipefail
repo=$(cd "$1" && pwd); mkdir -p "$2"; out=$(cd "$2" && pwd)
version=$(node -p "require('$repo/node_modules/@playwright/test/package.json').version")
rev=$(node -p "require('$repo/node_modules/playwright-core/browsers.json').browsers.find(b=>b.name==='firefox').revision")
[ -e "$out/firefox-$rev/INSTALLATION_COMPLETE" ] && { echo "already there: $out/firefox-$rev"; exit 0; }
api=https://mcr.microsoft.com/v2/playwright; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
arch=$([ "$(uname -m)" = aarch64 ] && echo arm64 || echo amd64)
get() { curl -sSfL --retry 4 -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json' "$api/$1"; }
digest=$(get "manifests/v$version-noble" | node -p "JSON.parse(require('fs').readFileSync(0)).manifests.find(m=>m.platform.architecture==='$arch').digest")
# Newest layers first: the browsers are in the last ones. Each layer is 100-300 MB.
for layer in $(get "manifests/$digest" | node -p "JSON.parse(require('fs').readFileSync(0)).layers.map(l=>l.digest).reverse().join(' ')"); do
  get "blobs/$layer" > "$tmp/layer"
  echo "${layer#sha256:}  $tmp/layer" | sha256sum -c --quiet
  if tar -tzf "$tmp/layer" > "$tmp/list" && grep -q "^ms-playwright/firefox-$rev/" "$tmp/list"; then
    tar -xzf "$tmp/layer" -C "$out" --strip-components=1 --no-same-owner "ms-playwright/firefox-$rev"
    touch "$out/firefox-$rev/INSTALLATION_COMPLETE"
    echo "installed $out/firefox-$rev"; exit 0
  fi
done
echo "no firefox-$rev in the image" >&2; exit 1

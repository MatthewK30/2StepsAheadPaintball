#!/bin/sh
# Sends the public folder to the GitHub Pages repo. Run it after pushing main, so the
# pages and the Render server (server.js) stay on the same version.
set -e
cd "$(dirname "$0")/.."
REPO=https://github.com/DoubleA-Digital/2StepsAhead.git
OLD=$(git ls-remote "$REPO" refs/heads/main | cut -f1)
[ -n "$OLD" ] && git fetch -q "$REPO" main
NEW=$(git commit-tree "HEAD:public" ${OLD:+-p "$OLD"} -m "Publish $(git rev-parse --short HEAD) from MatthewK30/2StepsAheadPaintball")
git push "$REPO" "$NEW:refs/heads/main"

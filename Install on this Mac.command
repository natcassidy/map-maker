#!/bin/bash
# Double-click this on the Mac. It makes Meridian and Excerpt right here and puts them into Applications.
# Do it again to get the newest version. Maps, clips and videos are kept elsewhere and stay as they are.
# It needs the internet: to look for a newer version, and for the parts the apps are made of.
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
TOOLS="$HOME/Library/Application Support/Meridian and Excerpt tools"   # only Node lives here, and only if this Mac has none
NODE_VERSION="v24.24.0"
APPLICATIONS="/Applications"

say() { printf '\n%s\n' "$1"; }
stop() { say "It did not work: $1"; echo "Nothing in Applications was broken. You can close this window, or send what it says above to Claude."; read -r -p "Press Enter to finish. " _; exit 1; }

say "Making Meridian and Excerpt. This takes a few minutes. You can leave this window alone."
[ "$(uname -s)" = Darwin ] || stop "this only works on a Mac."
[ "$(uname -m)" = arm64 ] || stop "this Mac does not have an Apple chip."
cd "$HERE" || stop "the project folder could not be opened."

# The newest version, if the folder came from GitHub Desktop or git. A folder that was downloaded as a ZIP stays as it is.
if [ -z "${MERIDIAN_UPDATED:-}" ] && [ -d .git ] && xcode-select -p >/dev/null 2>&1; then
  say "Looking for a newer version…"
  if GIT_TERMINAL_PROMPT=0 git pull --ff-only; then MERIDIAN_UPDATED=1 exec /bin/bash "$HERE/Install on this Mac.command"; else echo "Could not get a newer version, so the one in this folder is used."; fi
fi

# Node runs the tools that put the apps together
good() { "$1" -e 'const [a, b] = process.versions.node.split("."); process.exit(+a > 22 || (+a === 22 && +b >= 12) ? 0 : 1)' >/dev/null 2>&1; }
NODE=""
for n in "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node "$TOOLS/node-$NODE_VERSION-darwin-arm64/bin/node"; do
  if [ -n "$n" ] && [ -x "$n" ] && good "$n"; then NODE="$n"; break; fi
done
if [ -z "$NODE" ]; then
  say "Getting Node, which puts the apps together…"
  mkdir -p "$TOOLS" && T="$(mktemp -d)" || stop "there is no room for it."
  FILE="node-$NODE_VERSION-darwin-arm64.tar.gz"
  curl -fL --progress-bar -o "$T/$FILE" "https://nodejs.org/dist/$NODE_VERSION/$FILE" && curl -fsSL -o "$T/sums" "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" || stop "Node could not be downloaded. Is the Mac online?"
  (cd "$T" && grep " $FILE\$" sums | shasum -a 256 -c - >/dev/null) || stop "the download of Node is damaged. Try again."
  tar -xzf "$T/$FILE" -C "$TOOLS" || stop "Node could not be unpacked."
  rm -rf "$T"; NODE="$TOOLS/node-$NODE_VERSION-darwin-arm64/bin/node"; good "$NODE" || stop "Node does not start."
fi
export PATH="$(dirname "$NODE"):$PATH"

cd "$HERE/app" || stop "the folder app is missing."
say "Getting the parts…"
npm ci --no-audit --no-fund || stop "the parts could not be downloaded. Is the Mac online?"
npx --no-install install-electron || stop "the largest part could not be downloaded. Is the Mac online?"

for NAME in Meridian Excerpt; do
  if [ "$NAME" = Excerpt ]; then JOB="package:quotes" FROM="$HERE/quotes/release"; else JOB="package" FROM="$HERE/app/release"; fi
  say "Making ${NAME}…"
  npm run --silent "$JOB" -- install || stop "$NAME could not be made."
  NEW="$FROM/$NAME-darwin-arm64/$NAME.app"; [ -d "$NEW" ] || stop "$NAME could not be found after it was made."
  if pgrep -xq "$NAME"; then
    say "$NAME is open. Please quit it. This goes on by itself then."
    osascript -e "tell application \"$NAME\" to quit" >/dev/null 2>&1 || true
    while pgrep -xq "$NAME"; do sleep 1; done
  fi
  # The new one is copied beside the old one first, so that there is always one that works
  rm -rf "$APPLICATIONS/.$NAME new.app"; ditto "$NEW" "$APPLICATIONS/.$NAME new.app" || stop "$NAME could not be copied into Applications."
  rm -rf "$APPLICATIONS/$NAME.app" && mv "$APPLICATIONS/.$NAME new.app" "$APPLICATIONS/$NAME.app" || stop "$NAME could not be put into Applications."
done

open "$APPLICATIONS/Meridian.app"; open "$APPLICATIONS/Excerpt.app"
say "Done. Meridian and Excerpt are in Applications. You can close this window."

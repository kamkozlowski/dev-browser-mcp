#!/usr/bin/env bash
set -euo pipefail

CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/dev-browser-mcp"
LOCK_FILE="$CACHE/.install.lock"
PKG_DIR="$CACHE/package"
ENTRY="$PKG_DIR/dist/index.js"

mkdir -p "$CACHE"

install_package() {
  cd "$CACHE"
  rm -rf package *.tgz
  npm pack github:kamkozlowski/dev-browser-mcp >/dev/null
  tar -xzf dev-browser-mcp-*.tgz
  rm -f dev-browser-mcp-*.tgz
  cd "$PKG_DIR"
  npm install
  npm run build
}

if [ ! -f "$ENTRY" ]; then
  if command -v flock >/dev/null 2>&1; then
    (
      flock -n 9 || flock 9
      if [ ! -f "$ENTRY" ]; then
        install_package
      fi
    ) 9>"$LOCK_FILE"
  else
    install_package
  fi
fi

if [ ! -f "$ENTRY" ]; then
  echo "dev-browser-mcp failed to install. Remove $CACHE and retry." >&2
  exit 1
fi

cd "$PKG_DIR"
exec node dist/index.js

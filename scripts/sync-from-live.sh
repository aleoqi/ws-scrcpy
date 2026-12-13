#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LIVE_PUBLIC="/mnt/usb_data/ws-scrcpy-public"
LIVE_HTTPS="/mnt/usb_data/ws-scrcpy-https"

mkdir -p "$REPO_DIR/public" "$REPO_DIR/https"

rsync -a --delete \
  --exclude='*.bak' \
  --exclude='.git' \
  "$LIVE_PUBLIC/" "$REPO_DIR/public/"

cp "$LIVE_HTTPS/nginx.conf" "$REPO_DIR/https/nginx.conf"

echo "[sync] Synced live ws-scrcpy assets into $REPO_DIR"
git -C "$REPO_DIR" status -s

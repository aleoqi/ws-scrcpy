#!/usr/bin/env bash
# ==============================================================================
# ws-scrcpy Enhanced — Idempotent One-Command / AI-Agent Friendly Deploy Script
# Usage:
#   bash scripts/deploy.sh                 # Full deploy (cert + docker compose + verify)
#   bash scripts/deploy.sh --regen-cert    # Regenerate SAN SSL certificate and deploy
#   bash scripts/deploy.sh --check-only    # Verify existing deployment & print access URLs
# ==============================================================================
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SSL_DIR="$REPO_DIR/https/ssl"
REGEN_CERT=0
CHECK_ONLY=0

for arg in "$@"; do
  case "$arg" in
    --regen-cert) REGEN_CERT=1 ;;
    --check-only) CHECK_ONLY=1 ;;
    -h|--help)
      echo "Usage: bash scripts/deploy.sh [--regen-cert] [--check-only]"
      exit 0
      ;;
    *)
      echo "[error] Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

log()  { echo "[deploy] $*"; }
warn() { echo "[warn]   $*" >&2; }
fail() { echo "[error]  $*" >&2; exit 1; }

# 1. Detect Docker Compose command (v2 plugin or v1 binary)
if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(docker-compose)
else
  fail "Docker Compose not found. Install Docker with Compose plugin first."
fi

# 2. Detect host IPs (LAN + Tailscale)
detect_lan_ip() {
  local ip=""
  if command -v ip >/dev/null 2>&1; then
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}')"
  fi
  if [ -z "$ip" ] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  echo "$ip"
}

detect_tailscale_ip() {
  if command -v tailscale >/dev/null 2>&1; then
    tailscale ip -4 2>/dev/null | head -n 1 || true
  fi
}

LAN_IP="$(detect_lan_ip || true)"
TS_IP="$(detect_tailscale_ip || true)"

# 3. Check ADB status (non-invasive: never kills running adb server)
check_adb() {
  if ! command -v adb >/dev/null 2>&1; then
    warn "Host 'adb' binary not found. Install android-tools-adb (Debian/Ubuntu: apt install -y adb) so ws-scrcpy can see USB devices."
    return
  fi
  adb start-server >/dev/null 2>&1 || true
  local devices
  devices="$(adb devices 2>/dev/null | tail -n +2 | sed '/^[[:space:]]*$/d' || true)"
  if [ -z "$devices" ]; then
    warn "No Android devices detected by 'adb devices'. Connect phone via USB and enable USB Debugging."
  elif echo "$devices" | grep -q "unauthorized"; then
    warn "Android device is UNAUTHORIZED. Unlock phone and tap 'Allow USB debugging'."
    echo "$devices"
  else
    log "ADB device(s) online:"
    echo "$devices" | sed 's/^/         /'
  fi
}

# 4. Generate self-signed HTTPS certificate with SAN (LAN + Tailscale + localhost)
ensure_ssl_cert() {
  mkdir -p "$SSL_DIR"
  if [ "$REGEN_CERT" -eq 0 ] && [ -s "$SSL_DIR/server.crt" ] && [ -s "$SSL_DIR/server.key" ]; then
    log "Existing SSL certificate found at $SSL_DIR (use --regen-cert to regenerate)."
    return
  fi

  command -v openssl >/dev/null 2>&1 || fail "'openssl' is required to generate HTTPS certificate."

  local san="DNS:localhost,DNS:ws-scrcpy.local,IP:127.0.0.1"
  [ -n "$LAN_IP" ] && san="${san},IP:${LAN_IP}"
  [ -n "$TS_IP" ]  && san="${san},IP:${TS_IP}"

  log "Generating self-signed SAN SSL certificate ($san)..."
  if openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
      -keyout "$SSL_DIR/server.key" \
      -out "$SSL_DIR/server.crt" \
      -subj "/CN=ws-scrcpy.local" \
      -addext "subjectAltName=${san}" >/dev/null 2>&1; then
    log "SSL certificate created with SAN."
  else
    # Fallback for older OpenSSL (<1.1.1) without -addext
    openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
      -keyout "$SSL_DIR/server.key" \
      -out "$SSL_DIR/server.crt" \
      -subj "/CN=ws-scrcpy.local" >/dev/null 2>&1
    log "SSL certificate created (legacy OpenSSL fallback)."
  fi
  chmod 600 "$SSL_DIR/server.key"
}

# 5. Wait & verify HTTP 8000 and HTTPS 8443 endpoints
verify_endpoints() {
  local ok_http=0 ok_https=0 ok_autofit=0
  for _ in $(seq 1 15); do
    if [ "$ok_http" -eq 0 ] && curl -fsS -o /dev/null --max-time 2 http://127.0.0.1:8000/ 2>/dev/null; then
      ok_http=1
    fi
    if [ "$ok_https" -eq 0 ] && curl -kfsS -o /dev/null --max-time 2 https://127.0.0.1:8443/ 2>/dev/null; then
      ok_https=1
    fi
    if [ "$ok_http" -eq 1 ] && [ "$ok_https" -eq 1 ]; then
      break
    fi
    sleep 1
  done

  if curl -kfsS --max-time 2 https://127.0.0.1:8443/ 2>/dev/null | grep -q "autofit.js"; then
    ok_autofit=1
  fi

  log "Health Check:"
  log "  - HTTP  :8000      : $([ "$ok_http" -eq 1 ] && echo 'OK' || echo 'FAILED')"
  log "  - HTTPS :8443      : $([ "$ok_https" -eq 1 ] && echo 'OK' || echo 'FAILED')"
  log "  - autofit.js hook  : $([ "$ok_autofit" -eq 1 ] && echo 'OK' || echo 'MISSING')"

  [ "$ok_http" -eq 1 ] && [ "$ok_https" -eq 1 ] && [ "$ok_autofit" -eq 1 ]
}

print_summary() {
  echo ""
  echo "============================================================"
  echo " ws-scrcpy Enhanced Ready"
  echo "============================================================"
  echo " Local HTTPS (recommended) : https://127.0.0.1:8443/"
  echo " Local HTTP                : http://127.0.0.1:8000/"
  if [ -n "$LAN_IP" ]; then
    echo " LAN HTTPS                 : https://${LAN_IP}:8443/"
    echo " LAN HTTP                  : http://${LAN_IP}:8000/"
  fi
  if [ -n "$TS_IP" ]; then
    echo " Tailscale Remote HTTPS    : https://${TS_IP}:8443/"
  else
    echo " Tailscale                 : not detected (install Tailscale for remote access anywhere)"
  fi
  echo "============================================================"
}

check_adb

if [ "$CHECK_ONLY" -eq 1 ]; then
  if verify_endpoints; then
    print_summary
    exit 0
  else
    fail "Verification failed. Check 'docker ps' and container logs."
  fi
fi

ensure_ssl_cert

log "Starting containers via ${COMPOSE_CMD[*]}..."
(cd "$REPO_DIR" && "${COMPOSE_CMD[@]}" up -d --force-recreate)

if verify_endpoints; then
  print_summary
else
  fail "Containers started, but endpoint verification failed. Inspect 'docker logs ws-scrcpy' and 'docker logs ws-scrcpy-https'."
fi

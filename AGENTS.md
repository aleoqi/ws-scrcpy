# AGENTS.md — AI Agent Quick-Deploy Runbook

This repository (`ws-scrcpy Enhanced`) is designed for **zero-friction, one-shot deployment by AI coding/ops agents** (Claude Code, Antigravity, Cursor, Codex, OpenClaw, etc.) on Linux / Armbian / NAS / Raspberry Pi hosts.

## 1. One-Command Idempotent Deployment

Run from the repository root:

```bash
bash scripts/deploy.sh
```

What `scripts/deploy.sh` does automatically (non-interactive, idempotent):
1. Checks `docker compose` (v2 or v1) and host `adb` status (`adb start-server` without killing existing streams).
2. Auto-detects host LAN IP and Tailscale IP (`tailscale ip -4`).
3. Generates a self-signed SAN SSL certificate in `https/ssl/` covering `localhost`, `127.0.0.1`, LAN IP, and Tailscale IP (skips if already present; pass `--regen-cert` to refresh).
4. Starts both containers (`ws-scrcpy` on `:8000` + `ws-scrcpy-https` Nginx on `:8443`) mounting `./public -> /ws-scrcpy/dist/public`.
5. Verifies HTTP `:8000`, HTTPS `:8443`, and `autofit.js` injection, then prints ready-to-share URLs.

## 2. Check Existing Deployment Only (Non-Destructive)

```bash
bash scripts/deploy.sh --check-only
```

## 3. Prerequisites & Environment Notes

- **Required on host**: `docker`, `docker compose` (or `docker-compose`), `openssl`, `curl`, and `adb` (`apt install -y adb` on Debian/Ubuntu/Armbian).
- **Network mode**: Both containers use `network_mode: host` so `ws-scrcpy` directly reaches the host ADB daemon on `127.0.0.1:5037`.
- **Ports**:
  - `8000`: HTTP (`ws-scrcpy`)
  - `8443`: HTTPS + WebSocket reverse proxy (`nginx:alpine`, recommended for full clipboard sync)
  - If `:8000` or `:8443` is already bound by another service on the host, edit `https/nginx.conf` (port `8443`) or pass `WS_SCRCPY_PORT` / adjust `docker-compose.yml` before deploying.
- **Android phone settings**:
  - Enable **Developer Options** and **USB Debugging**.
  - On **MIUI / HyperOS (Xiaomi/Redmi)**, also enable **USB Debugging (Security Settings)** — otherwise touch/keyboard injection will be silently ignored.
  - **Safety rule for agents**: Never automate clicks near Developer Options / USB Debugging toggles.

## 4. Optional: Anywhere Remote Access via Tailscale

If the user wants to control the phone from outside their LAN:
1. Check if Tailscale is installed: `tailscale status`
2. If connected, run `bash scripts/deploy.sh --regen-cert` so the Tailscale IP (`100.x.x.x`) is included in the HTTPS certificate SAN.
3. Provide `https://<tailscale-ip>:8443/` to the user. `autofit.js` automatically adapts bitrate (`7 Mbps` remote / `16 Mbps` local Wi-Fi via RTT probe).

## 5. Fast Troubleshooting for Agents

| Symptom | Check Command | Fix |
| :--- | :--- | :--- |
| Browser shows empty device list | `adb devices` | Run `adb start-server`, verify USB cable, confirm phone unlocked & authorized |
| `adb devices` shows `unauthorized` | `adb devices` | Ask user to unlock phone and tap "Always allow USB debugging" |
| Video works but touch/typing ignored (Xiaomi/MIUI) | `adb shell getprop persist.security.adbinput` | Ask user to enable **USB Debugging (Security Settings)** in phone Developer Options |
| Browser loads old `autofit.js` | `curl -sk https://127.0.0.1:8443/ \| grep autofit` | Verify `./public` volume mount and ask user to hard-refresh (`Ctrl+F5`) |
| `8443` fails TLS handshake | `ls -la https/ssl/` | Run `bash scripts/deploy.sh --regen-cert` |

#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: FAMILY_DOMAIN=family.example.com FAMILY_HUB_IMAGE=ghcr.io/owner/repo/family-hub@sha256:... $0 <deploy-user> <server-ip> [repo-url] [branch]"
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then usage; exit 0; fi
if [[ $# -lt 2 || $# -gt 4 ]]; then usage >&2; exit 1; fi

DEPLOY_USER="$1"
SERVER_IP="$2"
APP_DOMAIN="${FAMILY_DOMAIN:-${APP_DOMAIN:-}}"
IMAGE="${FAMILY_HUB_IMAGE:-}"
VERIFY_PUBLIC_DEPLOYMENT="${VERIFY_PUBLIC_DEPLOYMENT:-1}"

[[ "$APP_DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "FAMILY_DOMAIN must be a valid DNS name." >&2; exit 1; }
[[ "$IMAGE" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]] || { echo "FAMILY_HUB_IMAGE must be an immutable GHCR digest." >&2; exit 1; }
[[ "$VERIFY_PUBLIC_DEPLOYMENT" =~ ^[01]$ ]] || { echo "VERIFY_PUBLIC_DEPLOYMENT must be 0 or 1." >&2; exit 1; }

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PAYLOAD_FILE="$(mktemp)"
trap 'rm -f "$PAYLOAD_FILE"' EXIT
chmod 0600 "$PAYLOAD_FILE"
printf '%s\n' \
  "FAMILY_HUB_IMAGE=${IMAGE}" \
  "NODE_ENV=production" \
  "FAMILY_HUB_TIME_ZONE=${FAMILY_HUB_TIME_ZONE:-America/Detroit}" \
  "FAMILY_HUB_LOCATION_LABEL=${FAMILY_HUB_LOCATION_LABEL:-Detroit, MI}" \
  "FAMILY_HUB_WEATHER_LATITUDE=${FAMILY_HUB_WEATHER_LATITUDE:-42.3314}" \
  "FAMILY_HUB_WEATHER_LONGITUDE=${FAMILY_HUB_WEATHER_LONGITUDE:--83.0458}" \
  "FAMILY_HUB_SEED_DEMO_DATA=0" >"$PAYLOAD_FILE"

[[ "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]*$ && "$SERVER_IP" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || exit 1
target="${DEPLOY_USER}@${SERVER_IP}"
options=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15)
release="$(ssh "${options[@]}" "$target" 'mktemp -d /tmp/family-hub.XXXXXXXXXXXX')"
[[ "$release" =~ ^/tmp/family-hub\.[a-zA-Z0-9]{12}$ ]] || exit 1
registry=""
cleanup() {
  rm -f "$PAYLOAD_FILE"
  if [[ -n "$registry" ]]; then rm -rf -- "$registry"; fi
  ssh "${options[@]}" "$target" "rm -rf -- '$release'" || true
}
trap cleanup EXIT
scp -q "${options[@]}" "$ROOT_DIR/compose.yml" "$ROOT_DIR/compose.production.yml" \
  "$ROOT_DIR/deploy/family-hub.caddy.template" "$ROOT_DIR/scripts/remote/deploy-production.sh" "$target:$release/"
scp -q "${options[@]}" "$PAYLOAD_FILE" "$target:$release/app.env"

if [[ -n "${GHCR_TOKEN:-}" ]]; then
  [[ "${GITHUB_ACTOR:-}" =~ ^[a-zA-Z0-9._-]+$ ]] || exit 1
  registry="$(mktemp -d)"
  # Keep the read-only registry credential out of the shared Docker configuration.
  printf '%s' "$GHCR_TOKEN" | docker --config "$registry" login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
  scp -q -r "${options[@]}" "$registry" "$target:$release/registry"
fi
ssh "${options[@]}" "$target" APP_DOMAIN="$APP_DOMAIN" VERIFY_PUBLIC_DEPLOYMENT="$VERIFY_PUBLIC_DEPLOYMENT" \
  "bash '$release/deploy-production.sh'"

#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/family-hub}"
ENV_FILE="${ENV_FILE:-/etc/family-hub/app.env}"
RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD_FILE="$RELEASE_DIR/app.env"
ROUTE_TEMPLATE="$RELEASE_DIR/family-hub.caddy.template"
APP_DOMAIN="${APP_DOMAIN:-}"
VERIFY_PUBLIC_DEPLOYMENT="${VERIFY_PUBLIC_DEPLOYMENT:-1}"
PREVIOUS_IMAGE=""

compose() {
  local docker_args=()
  if [[ -d "$RELEASE_DIR/registry" ]]; then docker_args=(--config "$RELEASE_DIR/registry"); fi
  sudo -n docker "${docker_args[@]}" compose -p family-hub --env-file "$ENV_FILE" \
    -f "$APP_DIR/compose.yml" -f "$APP_DIR/compose.production.yml" "$@"
}

validate_inputs() {
  [[ "$APP_DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]
  [[ "$VERIFY_PUBLIC_DEPLOYMENT" =~ ^[01]$ ]]
  test -s "$PAYLOAD_FILE"
  test -s "$ROUTE_TEMPLATE"
}

acquire_lock() {
  exec 9>"$HOME/.family-hub-deploy.lock"
  flock -w 120 9
  sudo /usr/local/bin/vps-platform-check
}

prepare_release() {
  PREVIOUS_IMAGE="$(sudo sed -n 's/^FAMILY_HUB_IMAGE=//p' "$ENV_FILE" 2>/dev/null || true)"
  sudo install -d -m 0755 "$APP_DIR" "$APP_DIR/scripts"
  if [[ -n "$PREVIOUS_IMAGE" ]]; then
    sudo cp -p "$APP_DIR/compose.yml" "$APP_DIR/compose.yml.previous"
    sudo cp -p "$APP_DIR/compose.production.yml" "$APP_DIR/compose.production.yml.previous"
    sudo cp -p "$ENV_FILE" "$ENV_FILE.previous"
  fi
  sudo install -m 0644 "$RELEASE_DIR/compose.yml" "$APP_DIR/compose.yml"
  sudo install -m 0644 "$RELEASE_DIR/compose.production.yml" "$APP_DIR/compose.production.yml"
  sudo install -m 0755 "$RELEASE_DIR/deploy-production.sh" "$APP_DIR/scripts/deploy-production.sh"
  sudo install -d -m 0750 /etc/family-hub
  sudo install -m 0600 "$PAYLOAD_FILE" "$ENV_FILE"
}

rollback_release() {
  [[ -n "$PREVIOUS_IMAGE" ]] || return 0
  echo "Rolling Family Hub back to ${PREVIOUS_IMAGE}." >&2
  sudo cp -p "$APP_DIR/compose.yml.previous" "$APP_DIR/compose.yml" || return 1
  sudo cp -p "$APP_DIR/compose.production.yml.previous" "$APP_DIR/compose.production.yml" || return 1
  sudo cp -p "$ENV_FILE.previous" "$ENV_FILE" || return 1
  compose up -d --no-build family-hub || return 1
  wait_for_health
}

deploy_release() {
  compose pull family-hub || return 1
  # Migrate the legacy root-owned volume only. Docker initializes fresh volumes from the image.
  local data=/var/lib/docker/volumes/family-hub_family-hub-data/_data
  if sudo test -d "$data" && [[ "$(sudo stat -c %u "$data")" == 0 ]]; then
    sudo find "$data" -xdev -depth -uid 0 -exec chown -h 10001:10001 {} + || return 1
    sudo chmod 0700 "$data" || return 1
  fi
  compose up -d --no-build family-hub
}

wait_for_health() {
  local attempt
  for attempt in $(seq 1 30); do
    if compose exec -T family-hub node -e \
      "fetch('http://127.0.0.1:8788/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" </dev/null; then
      return 0
    fi
    if [[ "$attempt" -eq 30 ]]; then
      compose logs --tail=80 family-hub >&2 || true
      return 1
    fi
    sleep 2
  done
}

install_route() {
  sed "s/{{FAMILY_DOMAIN}}/${APP_DOMAIN}/g" "$ROUTE_TEMPLATE" | sudo /usr/local/bin/vps-route family-hub
}

verify_public() {
  [[ "$VERIFY_PUBLIC_DEPLOYMENT" == "0" ]] || \
    curl -fsS --retry 6 --retry-delay 5 "https://${APP_DOMAIN}/api/health" >/dev/null
}

show_status() { compose ps; }
announce_success() { echo "Family Hub deployed from an immutable image."; }

main() {
  validate_inputs
  acquire_lock
  prepare_release
  if ! deploy_release; then rollback_release; return 1; fi
  if ! wait_for_health; then rollback_release; return 1; fi
  if ! install_route; then rollback_release; return 1; fi
  if ! verify_public; then rollback_release; return 1; fi
  show_status
  announce_success
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi

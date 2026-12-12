#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/remote/deploy-production.sh
source "$ROOT_DIR/scripts/remote/deploy-production.sh"

TRACE_FILE="$(mktemp)"
PUBLIC_RESULT=0
trap 'rm -f "$TRACE_FILE"' EXIT
trace() { printf '%s\n' "$1" >>"$TRACE_FILE"; }
validate_inputs() { trace validate; }
acquire_lock() { trace lock; }
prepare_release() { trace prepare; }
deploy_release() { trace deploy; }
wait_for_health() { trace health; }
install_route() { trace route; }
verify_public() { trace public; return "$PUBLIC_RESULT"; }
show_status() { trace status; }
announce_success() { trace success; }
rollback_release() { trace rollback; }

main
diff -u <(printf '%s\n' validate lock prepare deploy health route public status success) "$TRACE_FILE"

: >"$TRACE_FILE"
PUBLIC_RESULT=1
if main; then
  echo "Expected public verification failure." >&2
  exit 1
fi
diff -u <(printf '%s\n' validate lock prepare deploy health route public rollback) "$TRACE_FILE"

echo "Remote deployment orchestration test passed."

# A failed pull must never fall through to starting an untested image.
(
  source "$ROOT_DIR/scripts/remote/deploy-production.sh"
  : >"$TRACE_FILE"
  compose() { trace "$1"; return 1; }
  if deploy_release; then exit 1; fi
  diff -u <(printf 'pull\n') "$TRACE_FILE"
)

# Verify the coordinator rejects untrusted paths and uses a private release directory.
(
  export FAMILY_DOMAIN=family.example.com GHCR_TOKEN=test-only GITHUB_ACTOR=example
  export FAMILY_HUB_IMAGE="ghcr.io/example/app@sha256:$(printf '%064d' 0)"
  ssh() {
    [[ "$*" == *StrictHostKeyChecking=yes* ]] || return 1
    if [[ "$*" == *mktemp* ]]; then echo /tmp/family-hub.123456789012; fi
  }
  scp() { [[ "$*" == *StrictHostKeyChecking=yes* && "$*" == */tmp/family-hub.123456789012/* ]]; }
  docker() { cat >/dev/null; }
  export -f ssh scp docker
  bash "$ROOT_DIR/scripts/deploy-vps.sh" deploy example.com
  if bash "$ROOT_DIR/scripts/deploy-vps.sh" deploy '-invalid'; then exit 1; fi
)

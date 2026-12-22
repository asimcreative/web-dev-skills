#!/usr/bin/env bash
# Atomic releases with rollback. Runs on the server as the deploy user.
#
#   release.sh deploy build.tar.gz   unpack, prepare, switch, check, undo on failure
#   release.sh rollback [RELEASE]    switch to the previous (or a named) release
#   release.sh list                  show releases, * marks the live one
#
# Settings come from the environment:
#   BASE           folder that holds releases/, shared/ and current (required)
#   SHARED         paths linked from shared/ into each release (default ".env storage")
#   ENTRY          file every release must contain (default "public/index.php")
#   BEFORE_SWITCH  command run inside the new release, such as migrations and caches
#   AFTER_SWITCH   command run after every switch, such as a PHP-FPM reload
#   HEALTH_URL     must answer with a 2xx status after the switch
#   KEEP           number of releases to keep (default 5)
set -euo pipefail

BASE=${BASE:?set BASE to the application folder}
SHARED=${SHARED-.env storage}
ENTRY=${ENTRY:-public/index.php}
KEEP=${KEEP:-5}
name_pattern='^[0-9]{14}$'

say() { printf '%s\n' "release: $*"; }
die() { printf '%s\n' "release: $*" >&2; exit 1; }

live() { if [ -L "$BASE/current" ]; then basename "$(readlink "$BASE/current")"; fi; }
all() { find "$BASE/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | grep -E "$name_pattern" | sort || true; }

switch_to() {
  # rename() replaces the old link in one step. "ln -sfn" removes it first and leaves a gap.
  if [ -L "$BASE/current.new" ]; then unlink "$BASE/current.new"; fi
  ln -s "releases/$1" "$BASE/current.new" || return 1
  mv -Tf "$BASE/current.new" "$BASE/current" || return 1
  if [ -n "${AFTER_SWITCH:-}" ]; then (cd "$BASE/current/" && bash -euo pipefail -c "$AFTER_SWITCH"); fi
}

healthy() {
  [ -n "${HEALTH_URL:-}" ] || return 0
  for _ in 1 2 3 4 5; do
    if curl -fsS --max-time 10 -o /dev/null "$HEALTH_URL"; then return 0; fi
    sleep 2
  done
  return 1
}

deploy() {
  local archive=${1:?archive file missing} id old dir item
  [ -f "$archive" ] || die "no such archive: $archive"
  tar -tzf "$archive" >/dev/null || die "archive is damaged: $archive"
  id=$(date -u +%Y%m%d%H%M%S)
  old=$(live)
  dir="$BASE/releases/$id"
  mkdir "$dir"
  # Until the switch, a failure only leaves an unused folder behind, so remove it.
  trap 'rm -rf -- "${BASE:?}/releases/'"$id"'"; rmdir "$BASE/.lock"' EXIT
  tar -xzf "$archive" -C "$dir"
  [ -f "$dir/$ENTRY" ] || die "archive has no $ENTRY"
  for item in $SHARED; do
    [ -e "$BASE/shared/$item" ] || die "missing shared/$item, create it once by hand"
    rm -rf -- "${dir:?}/$item"
    mkdir -p "$(dirname "$dir/$item")"
    ln -s "$BASE/shared/$item" "$dir/$item"
  done
  if [ -n "${BEFORE_SWITCH:-}" ]; then
    (cd "$dir" && bash -euo pipefail -c "$BEFORE_SWITCH") || die "prepare step failed, the live release is unchanged"
  fi
  trap 'rmdir "$BASE/.lock"' EXIT
  if switch_to "$id" && healthy; then
    say "live: $id (was ${old:-nothing})"
  else
    [ -n "$old" ] || die "$id is unhealthy and there is no older release"
    switch_to "$old" || say "the after-switch command failed during the undo" >&2
    # Renamed so a later rollback cannot pick it, kept so the user can look at it.
    mv "$dir" "$BASE/releases/failed-$id"
    die "$id failed after the switch, went back to $old. See releases/failed-$id"
  fi
  { all | grep -vxE "$id|${old:-none}" || true; } | head -n "-$((KEEP > 2 ? KEEP - 2 : 0))" | while read -r item; do
    rm -rf -- "${BASE:?}/releases/$item"
  done
}

rollback() {
  local now target=${1:-}
  now=$(live)
  [ -n "$now" ] || die "nothing is live"
  if [ -z "$target" ]; then target=$(all | awk -v now="$now" '$0 < now' | tail -n 1); fi
  [ -n "$target" ] || die "no release older than $now"
  [[ $target =~ $name_pattern && -d "$BASE/releases/$target" ]] || die "no such release: $target"
  switch_to "$target"
  healthy || die "switched to $target, but it is unhealthy"
  say "live: $target (was $now). Database changes were not undone."
}

[ -d "$BASE/releases" ] && [ -d "$BASE/shared" ] || die "$BASE needs releases/ and shared/"
command=${1:-list}
[ $# -eq 0 ] || shift
if [ "$command" = list ]; then
  all | while read -r item; do if [ "$item" = "$(live)" ]; then say "$item *"; else say "$item"; fi; done
  exit 0
fi
mkdir "$BASE/.lock" 2>/dev/null || die "another run is active, or a crashed one left $BASE/.lock"
trap 'rmdir "$BASE/.lock"' EXIT
case $command in
  deploy) deploy "$@" ;;
  rollback) rollback "$@" ;;
  *) die "unknown command: $command" ;;
esac

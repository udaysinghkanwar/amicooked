#!/bin/sh
# Am I Cooked installer for macOS and Linux.
#   curl -fsSL https://amicooked-mcp.vercel.app/install.sh | sh
# Options: --no-setup (or AMICOOKED_NO_SETUP=1) to skip `amicooked setup`;
#          --school <id|url>, --clients <list>, --yes forwarded to setup.
#          AMICOOKED_CLIENTS selects apps for both installers.
#          AMICOOKED_VERSION=v0.1.0 to pin a release.
set -eu

REPO="udaysinghkanwar/amicooked"
INSTALL_DIR="${AMICOOKED_HOME:-$HOME/.amicooked}/bin"
RUN_SETUP=1
[ "${AMICOOKED_NO_SETUP:-}" = "1" ] && RUN_SETUP=0
# Remove only the installer flag; keep every setup argument as its own argument.
remaining=$#
while [ "$remaining" -gt 0 ]; do
  arg=$1
  shift
  remaining=$((remaining - 1))
  case "$arg" in
    --no-setup) RUN_SETUP=0 ;;
    *) set -- "$@" "$arg" ;;
  esac
done
if [ -n "${AMICOOKED_SCHOOL:-}" ]; then
  set -- --school "$AMICOOKED_SCHOOL" "$@"
fi
if [ -n "${AMICOOKED_CLIENTS:-}" ]; then
  set -- --clients "$AMICOOKED_CLIENTS" "$@"
fi

say() { printf '%s\n' "$*"; }
fail() { say "Am I Cooked: $*"; exit 1; }

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "this installer is for macOS and Linux. On Windows run: irm https://amicooked-mcp.vercel.app/install.ps1 | iex" ;;
esac
case "$(uname -m)" in
  arm64 | aarch64) arch=arm64 ;;
  x86_64 | amd64) arch=x64 ;;
  *) fail "unsupported CPU $(uname -m). If you have Node.js, run: npx -y amicooked@0 setup" ;;
esac
# Intel Macs running under Rosetta still report x86_64; Apple silicon gets the native build
if [ "$os" = darwin ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then arch=arm64; fi
[ "$os-$arch" = linux-arm64 ] && fail "no Linux ARM build yet. If you have Node.js, run: npx -y amicooked@0 setup"

asset="amicooked-$os-$arch"
if [ -n "${AMICOOKED_DOWNLOAD_BASE:-}" ]; then
  base="$AMICOOKED_DOWNLOAD_BASE"
elif [ -n "${AMICOOKED_VERSION:-}" ]; then
  base="https://github.com/$REPO/releases/download/$AMICOOKED_VERSION"
else
  base="https://github.com/$REPO/releases/latest/download"
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
# A download that stalls (under 10 KB/s for 30 seconds) is dropped and retried, so a dead connection
# can't leave the installer waiting forever
fetch() { curl -fsSL --retry 3 --retry-delay 2 --speed-limit 10240 --speed-time 30 "$1" -o "$2"; }

# In a terminal, the binary download draws a thin progress line so a slow connection doesn't look stuck:
#   Downloading  ━━━━━━━━━━━━━━━━  43% · 38/88 MB
# curl downloads quietly in the background while the line is redrawn from the file's size. Agents, CI and
# other non-terminal runs get the plain one-line message instead.
show_progress() {
  [ -t 2 ] && [ "${TERM:-dumb}" != dumb ] || return 1
  case "${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" in *[Uu][Tt][Ff]-8* | *[Uu][Tt][Ff]8*) line_char="━"; sep="·" ;; *) line_char="-"; sep="-" ;; esac
  if [ -z "${NO_COLOR:-}" ]; then
    on="$(printf '\033[38;5;216m')"; off="$(printf '\033[38;5;238m')"; dim="$(printf '\033[2m')"; ok="$(printf '\033[32m')"; reset="$(printf '\033[0m')"
  else
    on=""; off=""; dim=""; ok=""; reset=""
  fi
  return 0
}

mb() { awk -v b="$1" 'BEGIN { printf "%d", b / 1048576 + 0.5 }'; }

draw_line() { # $1 bytes so far, $2 total bytes (0 when unknown), $3 bar width
  so_far="$(mb "$1")"
  if [ "$2" -gt 0 ]; then
    pct=$(( $1 * 100 / $2 )); [ "$pct" -gt 100 ] && pct=100
    filled=$(( $3 * pct / 100 ))
    left=""; i=0; while [ "$i" -lt "$filled" ]; do left="$left$line_char"; i=$((i + 1)); done
    right=""; while [ "$i" -lt "$3" ]; do right="$right$line_char"; i=$((i + 1)); done
    printf '\r\033[KDownloading  %s%s%s%s%s  %s%s%% %s %s/%s MB%s' \
      "$on" "$left" "$off" "$right" "$reset" "$dim" "$pct" "$sep" "$so_far" "$(mb "$2")" "$reset" >&2
  else
    printf '\r\033[KDownloading  %s%s MB%s' "$dim" "$so_far" "$reset" >&2
  fi
}

download_with_progress() { # $1 url, $2 file
  # Say something straight away: the size lookup below can take a few seconds on a slow connection
  printf 'Downloading Am I Cooked...' >&2
  # The release redirects to GitHub's file host; the final response's Content-Length is the binary's size
  # (no size, as when the lookup fails, shows the MB downloaded so far instead of a bar)
  headers="$(curl -fsIL --max-time 10 "$1" 2>/dev/null)" || headers=""
  total="$(printf '%s\n' "$headers" | tr -d '\r' | awk '/^HTTP\// { n = 0 } tolower($1) == "content-length:" { n = $2 } END { print n + 0 }')"
  # Ask the terminal itself: stdin is the piped script and stdout may be captured, so tput can't see the window
  cols="$( { stty size </dev/tty | cut -d' ' -f2; } 2>/dev/null || true)"
  case "$cols" in '' | 0 | *[!0-9]*) cols=80 ;; esac
  # The line is about 30 characters plus the bar; keep it short so narrow windows don't wrap it
  width=$(( cols - 32 )); [ "$width" -gt 16 ] && width=16; [ "$width" -lt 6 ] && width=6
  # curl runs in the foreground so Ctrl-C stops it; the line is drawn by a background loop that ends when the
  # download finishes or the installer exits
  (
    while [ ! -f "$tmp/.downloaded" ] && kill -0 "$$" 2>/dev/null; do
      size=$( { wc -c <"$2" | tr -d ' '; } 2>/dev/null || true)
      draw_line "${size:-0}" "$total" "$width"
      sleep 0.2
    done
  ) &
  drawer=$!
  status=0
  fetch "$1" "$2" 2>"$tmp/download-error" || status=$?
  : >"$tmp/.downloaded"
  wait "$drawer" 2>/dev/null || true
  if [ "$status" -eq 0 ]; then
    [ "$line_char" = "━" ] && tick="✓" || tick="OK"
    printf '\r\033[K%s%s%s Downloaded Am I Cooked %s(%s MB)%s\n' "$ok" "$tick" "$reset" "$dim" "$(mb "$(wc -c <"$2" | tr -d ' ')")" "$reset" >&2
  else
    printf '\r\033[K' >&2
  fi
  return "$status"
}

if show_progress; then
  download_with_progress "$base/$asset" "$tmp/$asset" ||
    fail "Could not download Am I Cooked from $base. $(tail -n 1 "$tmp/download-error") Check your connection to GitHub and rerun the installer."
else
  say "Downloading Am I Cooked ($os-$arch)..."
  fetch "$base/$asset" "$tmp/$asset" 2>"$tmp/download-error" ||
    fail "Could not download Am I Cooked from $base. $(tail -n 1 "$tmp/download-error") Check your connection to GitHub and rerun the installer."
fi
fetch "$base/SHA256SUMS" "$tmp/SHA256SUMS" 2>"$tmp/download-error" ||
  fail "Could not verify the download because SHA256SUMS could not be fetched. $(tail -n 1 "$tmp/download-error") Check your connection and rerun the installer."

expected="$(grep " $asset\$" "$tmp/SHA256SUMS" | cut -d' ' -f1)"
if command -v sha256sum >/dev/null 2>&1; then
  actual="$(sha256sum "$tmp/$asset" | cut -d' ' -f1)"
else
  actual="$(shasum -a 256 "$tmp/$asset" | cut -d' ' -f1)"
fi
[ -n "$expected" ] && [ "$expected" = "$actual" ] ||
  fail "Checksum mismatch. The download was rejected. Rerun the installer to download a fresh copy."

if ! { mkdir -p "$INSTALL_DIR" && chmod +x "$tmp/$asset" && mv "$tmp/$asset" "$INSTALL_DIR/amicooked"; } 2>"$tmp/install-error"; then
  fail "Could not install to $INSTALL_DIR. $(tail -n 1 "$tmp/install-error") Check that the folder is writable and rerun the installer."
fi
say "Installed to $INSTALL_DIR/amicooked"

# Put it on PATH for future terminals
line="export PATH=\"$INSTALL_DIR:\$PATH\""
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *)
    for rc in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.profile"; do
      if [ -f "$rc" ] || [ "$rc" = "$HOME/.profile" ]; then
        grep -qs "$INSTALL_DIR" "$rc" || printf '\n# Am I Cooked\n%s\n' "$line" >>"$rc"
      fi
    done
    if [ -d "$HOME/.config/fish" ]; then
      mkdir -p "$HOME/.config/fish/conf.d"
      printf 'fish_add_path %s\n' "$INSTALL_DIR" >"$HOME/.config/fish/conf.d/amicooked.fish"
    fi
    ;;
esac

if [ "$RUN_SETUP" = 1 ]; then
  # When piped from curl, stdin is the script, so setup reads the keyboard through the terminal that
  # stdout or stderr is already attached to. Not /dev/tty: the binary cannot poll that on macOS and crashes.
  if [ -t 0 ]; then
    "$INSTALL_DIR/amicooked" setup "$@"
  elif [ -t 1 ]; then
    "$INSTALL_DIR/amicooked" setup "$@" <&1
  elif [ -t 2 ]; then
    "$INSTALL_DIR/amicooked" setup "$@" <&2
  elif [ "$#" -gt 0 ]; then
    # Agent-driven setup needs no terminal prompts when school and clients are supplied.
    "$INSTALL_DIR/amicooked" setup "$@"
  else
    say "Next: run \"$INSTALL_DIR/amicooked\" setup"
  fi
else
  say "Next: run \"$INSTALL_DIR/amicooked\" setup"
fi

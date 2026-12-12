#!/usr/bin/env bash
# Runs the acceptance walk on another GNOME Shell version inside Docker.
# Usage: tests/gnome/run.sh <version> <out-dir>     screenshots and shell.log end up in <out-dir>
# <version> is a folder next to this script (46, 47, 48, 49, 51), each with the Dockerfile for that shell.
# The image is built once and reused; remove it with: docker rmi noodle-gnome<version>
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
v="$1"
[ -f "$here/tests/gnome/$v/Dockerfile" ] || { echo "No tests/gnome/$v/Dockerfile"; exit 1; }
out="$(mkdir -p "$2" && cd "$2" && pwd)"
chmod 777 "$out"
docker image inspect "noodle-gnome$v" >/dev/null 2>&1 || docker build -q -t "noodle-gnome$v" "$here/tests/gnome/$v" >/dev/null
docker run --rm -v "$here:/src:ro" -v "$out:/out" "noodle-gnome$v" bash -c '
  mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
  mkdir work && cd /src && cp -r core extension tests install.sh ~/work/ && cd ~/work
  rm -f extension/core && ln -s ../core extension/core
  gnome-shell --version
  # The shell needs a system bus with logind on it. A container has neither, so fake both.
  export DBUS_SYSTEM_BUS_ADDRESS="$(dbus-daemon --session --fork --print-address)"
  python3 -m dbusmock --system --template logind >/dev/null 2>&1 &
  # From 47 on, the shell crashes at start if localed (keyboard layouts) is missing, so fake it too.
  python3 -m dbusmock --system org.freedesktop.locale1 /org/freedesktop/locale1 org.freedesktop.locale1 >/dev/null 2>&1 &
  sleep 2
  # From 48 on, the shell asks logind for its user. The mock template'"'"'s GetUser is broken
  # (it adds a number to a string), so replace it and add the user it should return.
  gdbus call --system -d org.freedesktop.login1 -o /org/freedesktop/login1 -m org.freedesktop.DBus.Mock.AddMethod \
    "" GetUser u o "ret = dbus.ObjectPath(\"/org/freedesktop/login1/user/%d\" % args[0])" >/dev/null
  gdbus call --system -d org.freedesktop.login1 -o /org/freedesktop/login1 -m org.freedesktop.DBus.Mock.AddUser \
    "$(id -u)" "$(id -un)" true >/dev/null
  gdbus call --system -d org.freedesktop.locale1 -o /org/freedesktop/locale1 -m org.freedesktop.DBus.Mock.AddProperties \
    org.freedesktop.locale1 "{\"Locale\": <[\"LANG=C.UTF-8\"]>, \"X11Layout\": <\"us\">, \"X11Model\": <\"\">, \"X11Variant\": <\"\">,
      \"X11Options\": <\"\">, \"VConsoleKeymap\": <\"us\">, \"VConsoleKeymapToggle\": <\"\">}" >/dev/null
  tests/acceptance.sh /out/state; code=$?
  chmod -R a+rwX /out/state
  exit $code
'

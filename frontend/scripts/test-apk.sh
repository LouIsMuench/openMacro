#!/usr/bin/env bash
# Runs the Android app tests (frontend/e2e-android) on a phone or emulator connected through adb.
#
#   scripts/test-apk.sh            build the test APK, install it, run the tests
#   scripts/test-apk.sh --no-build install + run the last test APK
#
# The test APK is its own app (io.github.louismuench.openmacro.test, "openMacro" with a -test version): it installs
# next to your real app and never touches its data. Tests clear the test app's data before each test.
#
# Needs: adb on this machine (Android platform tools) and a device in `adb devices` – a phone with USB debugging
# (Settings → Developer options) or an emulator. Playwright runs in the frontend dev container and reaches the
# adb server of this machine; the server is restarted to listen beyond localhost for that.
#
# The device's Android System WebView (or Chrome) must be version 105+ (Playwright uses element.checkVisibility).
# MEmu ships WebView 104 (Android 9): the app runs there, the tests do not – update the WebView via the Play Store.
# MEmu's `adb screencap` shows the WebView white; use page.screenshot() from Playwright instead.
set -euo pipefail

FRONTEND="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$FRONTEND/.." && pwd)"
export MSYS_NO_PATHCONV=1

if [ "${1:-}" = "--no-build" ]; then
  shift
else
  bash "$FRONTEND/scripts/build-apk.sh" debug
fi
APK="$(ls -t "$REPO"/dist-android/*-debug.apk | head -1)"

echo "▸ adb server reachable from Docker"
adb kill-server >/dev/null 2>&1 || true
adb -a start-server >/dev/null
DEVICES="$(adb devices | sed -n '2,$p' | grep -c 'device$' || true)"
if [ "$DEVICES" = 0 ]; then
  echo "✖ No device. Connect a phone with USB debugging (and allow it on the phone) or start an emulator." >&2
  exit 1
fi

echo "▸ Installing $(basename "$APK")"
adb install -r "$APK"

echo "▸ Playwright (Android)"
docker exec -w /app/frontend -e ADB_HOST=host.docker.internal ${OPENMACRO_CONTAINER:-openmacro-frontend-1} \
  npx playwright test -c playwright.android.config.ts "$@"

#!/usr/bin/env bash
# Builds the Android app (APK) without Android Studio — everything runs in Docker.
#
#   scripts/build-apk.sh            → signed release APK if a keystore is set up, else debug APK
#   scripts/build-apk.sh debug      → debug APK (installable for testing, not for updates via Play)
#
# 1. Web build for the app (relative paths, no service worker) + `cap sync` in the frontend dev container.
# 2. Gradle in an Android SDK container, with the dev container's node_modules volume (the Capacitor
#    plugins' Android sources live there). The SDK image comes with the Android SDK licenses accepted.
#
# Signing: keystore + signing.properties live OUTSIDE the repository, by default in
#   %USERPROFILE%/openmacro-signing/  (override with OPENMACRO_SIGNING_DIR)
# Keep that folder backed up: without the keystore no update of the installed app is possible.
set -euo pipefail

MODE="${1:-release}"
FRONTEND="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$FRONTEND/.." && pwd)"
SIGNING_DIR="${OPENMACRO_SIGNING_DIR:-$HOME/openmacro-signing}"
SDK_IMAGE="${OPENMACRO_SDK_IMAGE:-ghcr.io/cirruslabs/android-sdk:36}"
VERSION_CODE="$(git -C "$REPO" rev-list --count HEAD)"
# versionName from package.json (no Node needed on the host).
VERSION_NAME="$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$FRONTEND/package.json" | head -1)"
# Docker on Windows needs Windows paths for bind mounts.
winpath() { if command -v cygpath >/dev/null; then cygpath -w "$1"; else echo "$1"; fi; }

# Git Bash on Windows: from here on, keep container paths like /app as they are (Docker calls only).
export MSYS_NO_PATHCONV=1

echo "▸ Web build for Android + cap sync"
docker exec -w /app/frontend ${OPENMACRO_CONTAINER:-openmacro-frontend-1} sh -c "npm run build:native && npx cap sync android"

TASK=assembleDebug
SIGN_MOUNT=()
if [ "$MODE" = release ]; then
  if [ -f "$SIGNING_DIR/signing.properties" ]; then
    TASK=assembleRelease
    SIGN_MOUNT=(-v "$(winpath "$SIGNING_DIR"):/signing:ro" -e OPENMACRO_SIGNING_DIR=/signing)
  else
    echo "⚠ No keystore in $SIGNING_DIR – building a debug APK instead (see README → Android app)."
  fi
fi

echo "▸ Gradle $TASK (versionCode $VERSION_CODE, versionName $VERSION_NAME)"
docker run --rm \
  -v "$(winpath "$FRONTEND"):/app/frontend" -w /app/frontend/android \
  -v "${OPENMACRO_NODE_MODULES_VOLUME:-openmacro_frontend_node_modules}:/app/frontend/node_modules" \
  -v openmacro-gradle-cache:/root/.gradle \
  -e OPENMACRO_VERSION_CODE="$VERSION_CODE" -e OPENMACRO_VERSION_NAME="$VERSION_NAME" \
  "${SIGN_MOUNT[@]}" \
  "$SDK_IMAGE" sh -c "chmod +x gradlew && ./gradlew --no-daemon $TASK"

OUT="$FRONTEND/android/app/build/outputs/apk"
APK="$(ls -t "$OUT"/*/*.apk | head -1)"
mkdir -p "$REPO/dist-android"
cp "$APK" "$REPO/dist-android/openmacro-$VERSION_NAME-$VERSION_CODE-$MODE.apk"
echo "✔ $REPO/dist-android/openmacro-$VERSION_NAME-$VERSION_CODE-$MODE.apk"

#!/usr/bin/env bash
# Play AAB only. Unsigned QA builds cannot pass signature verification.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/store-qualification.py android-play --preflight
export PLETHORA_BUILD_PROFILE=store PLETHORA_DISTRIBUTION=android-play PLETHORA_TAURI=1
export VITE_PLETHORA_API_URL=https://api.useplethora.com
export ORG_GRADLE_PROJECT_plethoraNativeBackEnabled=true
unset PLETHORA_UNSIGNED_PLAY_QA
case "$#:$*" in
  0:)
    for var in PLETHORA_KEYSTORE_FILE PLETHORA_KEYSTORE_PASSWORD PLETHORA_KEYSTORE_ALIAS PLETHORA_KEYSTORE_KEY_PASSWORD PLETHORA_PLAY_UPLOAD_SHA256; do
      [[ -n "${!var:-}" ]] || { echo "Missing required Play signing input $var" >&2; exit 1; }
    done
    [[ -f "$PLETHORA_KEYSTORE_FILE" && "$PLETHORA_KEYSTORE_FILE" == /* ]] ||
      { echo "Use an absolute path to an existing Play upload keystore" >&2; exit 1; }
    ;;
  1:--unsigned-qa)
    unset PLETHORA_KEYSTORE_FILE PLETHORA_KEYSTORE_PASSWORD PLETHORA_KEYSTORE_ALIAS PLETHORA_KEYSTORE_KEY_PASSWORD
    export PLETHORA_UNSIGNED_PLAY_QA=1
    echo "UNSIGNED QA ONLY — cannot qualify or upload" >&2
    ;;
  *) echo "Expected no flags or --unsigned-qa" >&2; exit 1 ;;
esac
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export NDK_HOME="${NDK_HOME:-$ANDROID_HOME/ndk/27.2.12479018}"
[[ -d "$ANDROID_HOME/platforms/android-36" && -f "$NDK_HOME/source.properties" ]] ||
  { echo "Missing Android SDK 36 or NDK 27.2.12479018" >&2; exit 1; }
output=src-tauri/gen/android/app/build/outputs/bundle/universalRelease
stamp="$(mktemp)"
trap 'rm -f "$stamp"' EXIT
# Tauri runs the configured beforeBuildCommand once.
bash scripts/tauri-wrapper.sh android build --ci --target aarch64 --aab --features custom-protocol
shopt -s nullglob
candidates=()
for file in "$output"/*.aab; do
  if [[ -f "$file" && "$file" -nt "$stamp" ]]; then candidates+=("$file"); fi
done
[[ "${#candidates[@]}" == 1 ]] || { echo "Expected one fresh universalRelease AAB" >&2; exit 1; }
echo "Inspecting ${candidates[0]}"
python3 scripts/store-qualification.py android-play --artifact "${candidates[0]}" --inspect

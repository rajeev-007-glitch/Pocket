#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
adb="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
apk="${1:-app/build/local/Pocket-local.apk}"
name="${2:-Pocket-local.apk}"
[[ -f "$apk" && "$name" =~ '^[a-zA-Z0-9._-]+\.apk$' ]] || { echo "Missing APK or invalid destination name."; exit 1; }
dest="/sdcard/Download/$name"
"$adb" -d get-state | grep -qx device
"$adb" -d shell mkdir -p /sdcard/Download
"$adb" -d push "$apk" "$dest"
local_hash=$(shasum -a 256 "$apk" | awk '{print $1}')
device_hash=$("$adb" -d shell sha256sum "$dest" | awk '{print $1}')
[[ "$device_hash" == "$local_hash" ]] || { echo 'Phone copy did not verify.'; exit 1; }
"$adb" -d shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$dest" >/dev/null 2>&1 || true
echo "Verified: Files → Internal storage → Download → $name"

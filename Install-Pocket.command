#!/bin/zsh
set -eu
cd "${0:A:h}"
adb="$HOME/Library/Android/sdk/platform-tools/adb"
apk=app/build/local/Pocket-local.apk
echo "Unlock your Vivo and accept any USB debugging and installation prompts."
"$adb" start-server
for attempt in {1..45}; do
  if [[ "$("$adb" -d get-state 2>/dev/null || true)" == device ]]; then break; fi
  sleep 2
done
if [[ "$("$adb" -d shell getprop ro.product.manufacturer | tr -d '\r' | tr '[:upper:]' '[:lower:]')" != vivo ]]; then
  "$adb" devices -l
  echo "No single authorised Vivo found. Check USB debugging and try again."
  exit 1
fi
echo "Installing Pocket on $("$adb" -d shell getprop ro.product.model)"
"$adb" -d install -r "$apk"
"$adb" -d shell pm path in.pocket.ledger
if [[ -n "${1:-}" ]]; then
  dest="/sdcard/Download/Pocket-$(date +%Y%m%d-%H%M%S).json"
  "$adb" -d push "$1" "$dest"
  echo "In Pocket, open Backup & restore → Import Pocket JSON and select Downloads/${dest:t}."
fi
"$adb" -d shell am start -W -n in.pocket.ledger/.Main

#!/bin/zsh
set -eu
cd "${0:A:h}"
adb="$HOME/Library/Android/sdk/platform-tools/adb"
echo "Unlock your Vivo and approve the update if prompted."
if [[ "$("$adb" -d shell getprop ro.product.manufacturer | tr -d '\r' | tr '[:upper:]' '[:lower:]')" != vivo ]]; then
  echo "Connect and authorize your Vivo first."
  exit 1
fi
"$adb" -d install -r app/build/local/Pocket-local.apk
"$adb" -d shell am start -W -n in.pocket.ledger/.Main
./Copy-Pocket.command

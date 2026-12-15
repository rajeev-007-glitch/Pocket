#!/bin/bash
set -eu
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export PATH="$JAVA_HOME/bin:$PATH"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-37.0/android.jar"
out="$PWD/app/build/local"
version=0.7.0-preview.8
code=16
if [[ "${1:-}" == "--diagnostic" ]]; then
  out="$PWD/app/build/diagnostic"
  version=0.7.0-diagnostic
fi
mkdir -p "$out"
work=$(mktemp -d "$out/tmp.XXXXXX")
trap 'rm -rf "$work"' EXIT
main=app/src/main
sed -e '/android.permission.INTERNET/d' -e 's/<manifest /<manifest package="in.pocket.ledger" /' "$main/AndroidManifest.xml" > "$work/AndroidManifest.xml"
"$tools/aapt2" compile --dir "$main/res" -o "$work/resources.zip"
"$tools/aapt2" link "$work/resources.zip" -I "$platform" --manifest "$work/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 --version-code "$code" --version-name "$version" -A "$main/assets" -o "$work/base.apk"
mkdir "$work/classes"
javac --release 8 -encoding UTF-8 -classpath "$platform" -d "$work/classes" "$main/java/in/pocket/ledger/Main.java" app/src/local/java/in/pocket/ledger/Cloud.java
jar cf "$work/classes.jar" -C "$work/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$work" "$work/classes.jar"
(cd "$work" && zip -q base.apk classes.dex)
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
key=.local-signing/debug.jks
if [ ! -f "$key" ]; then
  (umask 077; mkdir -p .local-signing; keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US')
fi
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out "$out/Pocket-local.apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$out/Pocket-local.apk"
"$tools/aapt" dump badging "$out/Pocket-local.apk" | head -12

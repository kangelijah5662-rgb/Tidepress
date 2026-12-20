#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
app="$tmp/潮刻.app"
res="$app/Contents/Resources"
mkdir -p "$res" "$app/Contents/MacOS"
cp Info.plist "$app/Contents/"
cp bridge.js ../release/潮刻.html "$res/"
python3 icon.py "$tmp/Seal.iconset"
iconutil -c icns -o "$res/TidePress.icns" "$tmp/Seal.iconset"
for arch in arm64 x86_64; do
  xcrun swiftc -swift-version 5 -O -target "$arch-apple-macos14.0" main.swift -o "$tmp/$arch"
done
lipo -create "$tmp/arm64" "$tmp/x86_64" -output "$app/Contents/MacOS/TidePress"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict "$app"
"$app/Contents/MacOS/TidePress" --self-test
mkdir -p ../release
if [[ -e ../release/潮刻.app ]]; then mv ../release/潮刻.app "$tmp/previous.app"; fi
mv "$app" ../release/

#!/bin/zsh
set -eu
cd "$(dirname "$0")"
node build.cjs
node test.cjs
out=build
staging=$(mktemp -d "$out/.build.XXXXXXXX")
trap 'rm -rf "$staging"' EXIT
meterTest="$staging/beat"
nativeTest="$staging/sequence"
xcrun clang -fobjc-arc -mmacosx-version-min=13 -Wall -Wextra -Wno-unused-parameter -framework Foundation test_native.m -o "$nativeTest"
"$nativeTest"
if [[ -f test_auto_lyrics.m ]]; then
  xcrun clang -fobjc-arc -mmacosx-version-min=13 -Wall -Wextra -Wno-unused-parameter -framework Foundation test_auto_lyrics.m -o "$staging/auto"
  "$staging/auto"
fi
xcrun clang -fobjc-arc -mmacosx-version-min=13 -Wall -Wextra -Wno-unused-parameter -framework Foundation test_lrclib.m -o "$staging/lyrics"
"$staging/lyrics"
xcrun clang test_bass.c -o "$meterTest"
"$meterTest"
dst="$staging/Flow Fusion.app"
mkdir -p "$dst/Contents/MacOS" "$dst/Contents/Resources"
cp Info.plist "$dst/Contents/"
cp native.html "$dst/Contents/Resources/index.html"
xcrun clang -fobjc-arc -mmacosx-version-min=13 -Wall -Wextra -Wno-unused-parameter -Os -framework CoreText -framework AppKit -framework WebKit -framework ScriptingBridge -framework ImageIO -framework CoreGraphics -framework CoreAudio -framework UniformTypeIdentifiers Flow.m Pulse.m -o "$dst/Contents/MacOS/FlowFusion"
cp LICENSE NOTICE.md FLOW-MIT THREE-LICENSE Changes.md "$dst/Contents/Resources/"
codesign --force --sign - "$dst"
codesign --verify --strict --verbose=2 "$dst"

cmp native.html "$dst/Contents/Resources/index.html"
if [[ "${1:-}" == "--check" ]]; then exit 0; fi
test ! -e "$out/Flow Fusion.app"
mv "$dst" "$out/Flow Fusion.app"

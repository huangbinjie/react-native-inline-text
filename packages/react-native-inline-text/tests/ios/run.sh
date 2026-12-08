#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
test_dir=$(mktemp -d "${TMPDIR:-/tmp}/inline-text-tests.XXXXXXXX")
bundle_id="dev.inlinetext.regression.test$$"
simulator=${1:-booted}
app="$test_dir/InlineTextTests.app"
cleanup() {
  xcrun simctl uninstall "$simulator" "$bundle_id" >/dev/null 2>&1 || true
  rm -r -- "$test_dir"
}
trap cleanup EXIT

mkdir -p "$app" "$test_dir/fabric/React" "$test_dir/codegen/react/renderer/components/InlineTextSpec"
ln -s "$PWD/tests/ios/FabricTestShim.h" "$test_dir/fabric/React/RCTViewComponentView.h"
printf '#import <React/RCTViewComponentView.h>\n' > "$test_dir/fabric/React/RCTConversions.h"
for header in ComponentDescriptors EventEmitters Props RCTComponentViewHelpers; do
  printf '#import <React/RCTViewComponentView.h>\n' > "$test_dir/codegen/react/renderer/components/InlineTextSpec/$header.h"
done

cat > "$app/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$bundle_id</string>
  <key>CFBundleExecutable</key><string>InlineTextTests</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>MinimumOSVersion</key><string>15.1</string>
  <key>UIDeviceFamily</key><array><integer>1</integer><integer>2</integer></array>
</dict></plist>
EOF

sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -target "$(uname -m)-apple-ios15.1-simulator" -isysroot "$sdk" \
  -fobjc-arc -I ios -I "$test_dir/fabric" -I "$test_dir/codegen" -framework UIKit -framework CoreGraphics -framework CoreText -lc++ \
  ios/RNITTextStorage.m ios/RNITTextView.m ios/RNITTextInputComponentView.mm ios/RNITTextComponentView.mm \
  tests/ios/NativeEditingTests.mm tests/ios/NativeTypographyTests.m \
  -o "$app/InlineTextTests"
codesign -s - "$app"
xcrun simctl install "$simulator" "$app"
xcrun simctl launch "$simulator" "$bundle_id"
data_dir=$(xcrun simctl get_app_container "$simulator" "$bundle_id" data)
report="$data_dir/Documents/test-results.txt"
for attempt in {1..60}; do
  if [[ -f "$report" ]]; then break; fi
  sleep 1
done
if [[ ! -f "$report" ]]; then
  echo "The test app did not produce a result within 60 seconds." >&2
  xcrun simctl spawn "$simulator" log show --last 2m --predicate 'process == "InlineTextTests"' | tail -60 >&2 || true
  exit 1
fi
cat "$report"
grep -q '^RESULT 0 failures' "$report"

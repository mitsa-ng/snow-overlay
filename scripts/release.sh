#!/usr/bin/env bash
# 推送新版本：改版本號 → 測試 → 建置 macOS + Windows → 產生 latest.json → 發 GitHub Release
# 已安裝的 App 開啟時會讀 latest.json，看到新版就問使用者要不要更新。
#
#   scripts/release.sh 0.3.1 "這一版改了什麼"
#
# 需要：~/.tauri/snow-overlay.key（更新簽章私鑰，弄丟就無法再推更新）、gh 已登入、
#       cargo-xwin + makensis（Windows 建置）、鑰匙圈裡的 Apple Development 憑證。
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${1:?用法：scripts/release.sh <版本> \"更新說明\"}"
NOTES="${2:?請寫一句更新說明，使用者在更新提示裡會看到}"
REPO="mitsa-ng/snow-overlay"
DIST="dist/v$VERSION"

[[ -z "$(git status --porcelain)" ]] || { echo "工作區有未提交的改動，先 commit 再發版"; exit 1; }

export TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/snow-overlay.key"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"
[[ -f "$TAURI_SIGNING_PRIVATE_KEY" ]] || { echo "找不到 $TAURI_SIGNING_PRIVATE_KEY"; exit 1; }
export APPLE_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:-$(security find-identity -v -p codesigning | grep -m1 -o '"Apple Development[^"]*"' | tr -d '"')}"

# 版本號（tauri.conf.json、Cargo.toml）
sed -i '' "s/\"version\": \"[0-9.]*\"/\"version\": \"$VERSION\"/" src-tauri/tauri.conf.json
sed -i '' "s/^version = \"[0-9.]*\"/version = \"$VERSION\"/" src-tauri/Cargo.toml

node test_snow.mjs
(cd src-tauri && cargo test --quiet)

npx tauri build --bundles app,dmg
npm run build:windows

MAC=src-tauri/target/release/bundle
WIN=src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis
rm -rf "$DIST" && mkdir -p "$DIST"
cp "$MAC/dmg/Snow Overlay_${VERSION}_aarch64.dmg" "$DIST/SnowOverlay-mac-arm64.dmg"
cp "$MAC/macos/Snow Overlay.app.tar.gz" "$DIST/SnowOverlay-mac-arm64.app.tar.gz"
cp "$WIN/Snow Overlay_${VERSION}_x64-setup.exe" "$DIST/SnowOverlay-windows-x64-setup.exe"

URL="https://github.com/$REPO/releases/download/v$VERSION"
VERSION="$VERSION" NOTES="$NOTES" URL="$URL" \
MAC_SIG="$(cat "$MAC/macos/Snow Overlay.app.tar.gz.sig")" \
WIN_SIG="$(cat "$WIN/Snow Overlay_${VERSION}_x64-setup.exe.sig")" \
node -e '
const e = process.env;
console.log(JSON.stringify({
  version: e.VERSION, notes: e.NOTES, pub_date: new Date().toISOString(),
  platforms: {
    "darwin-aarch64": { signature: e.MAC_SIG, url: `${e.URL}/SnowOverlay-mac-arm64.app.tar.gz` },
    "windows-x86_64": { signature: e.WIN_SIG, url: `${e.URL}/SnowOverlay-windows-x64-setup.exe` },
  },
}, null, 2));' > "$DIST/latest.json"

git add src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "Release v$VERSION"
git push
gh release create "v$VERSION" "$DIST"/* --repo "$REPO" --title "Snow Overlay v$VERSION" --notes "$NOTES"
echo "已發布 v$VERSION：https://github.com/$REPO/releases/tag/v$VERSION"

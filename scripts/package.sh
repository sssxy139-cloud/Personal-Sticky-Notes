#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v node >/dev/null 2>&1; then
  FALLBACK_NODE="/Users/apple/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin"
  if [[ -x "$FALLBACK_NODE/node" ]]; then
    export PATH="$FALLBACK_NODE:$PATH"
  else
    echo "找不到 node，请先安装 Node.js。" >&2
    exit 1
  fi
fi

unset ELECTRON_RUN_AS_NODE
export PATH="$ROOT/node_modules/.bin:$PATH"

if [[ ! -x "$ROOT/node_modules/.bin/electron-packager" ]]; then
  echo "依赖未安装，请先运行 pnpm install。" >&2
  exit 1
fi

electron-packager . 便签栈 \
  --platform=darwin \
  --arch=arm64 \
  --out=dist \
  --overwrite \
  --asar \
  --icon=assets/icon.icns \
  --app-bundle-id=com.stickystack.desktop \
  --app-version=1.0.0 \
  --app-category-type=public.app-category.productivity \
  --ignore="^/(dist|scripts|assets/iconset|node_modules)"

BUILT_APP="$ROOT/dist/便签栈-darwin-arm64/便签栈.app"
APP="$ROOT/dist/便签栈.app"
rm -rf "$APP"
mv "$BUILT_APP" "$APP"
rmdir "$ROOT/dist/便签栈-darwin-arm64" 2>/dev/null || true

# electron-packager 19 currently looks for the newer .icon format and skips
# the .icns file, so install the generated icon ourselves.
cp "$ROOT/assets/icon.icns" "$APP/Contents/Resources/icon.icns"
plutil -replace CFBundleIconFile -string "icon.icns" "$APP/Contents/Info.plist"

# This is a locally built app without a Developer ID certificate.
# Clear quarantine so it opens directly on this Mac.
xattr -cr "$APP"

echo
echo "打包完成：$APP"
du -sh "$APP"

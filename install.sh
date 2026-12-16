#!/usr/bin/env bash
# Cài base-wework-mcp trên máy này: thư viện, đăng nhập Base, đăng ký vào Claude Code.
set -euo pipefail
cd "$(dirname "$0")"
DIR="$(pwd)"

command -v node >/dev/null || { echo "Cần cài Node.js 20 trở lên trước."; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "Node.js hiện là $(node -v), cần 20 trở lên."; exit 1; }

echo "==> Cài thư viện"
npm install --omit=dev --no-audit --no-fund

if [ ! -f dist/index.js ]; then
  echo "==> Chưa có dist/, build từ mã nguồn"
  npm install --no-audit --no-fund
  npm run build
fi

echo "==> Mở Chrome để đăng nhập Base (tối đa 5 phút)"
node dist/index.js login

if command -v claude >/dev/null; then
  echo "==> Đăng ký MCP vào Claude Code"
  claude mcp remove base-wework -s user >/dev/null 2>&1 || true
  claude mcp add base-wework --scope user -- node "$DIR/dist/index.js"
  echo "Xong. Mở phiên Claude Code mới để dùng các tool base_*."
else
  echo "Không thấy lệnh claude. Tự thêm MCP với lệnh: node $DIR/dist/index.js"
fi

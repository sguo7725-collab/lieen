#!/usr/bin/env bash
# 国内服务器连不上 GitHub 时用：经 jsDelivr CDN 下载 app/ 和 server/ 到 /opt/suisui（不需要 git）。
# 用法：bash fetch-cdn.sh <提交号>      提交号用完整 SHA，避免 CDN 缓存旧分支
set -euo pipefail
SHA=${1:?需要提交号}
REPO=${SUISUI_CDN_REPO:-sguo7725-collab/lieen}
CODE=/opt/suisui
TMP=$(mktemp -d)
curl -fsSL --retry 3 "https://data.jsdelivr.com/v1/packages/gh/$REPO@$SHA?structure=flat" -o "$TMP/list.json"
python3 -c "import json,sys;[print(f['name']) for f in json.load(open(sys.argv[1]))['files'] if f['name'].startswith(('/app/','/server/'))]" "$TMP/list.json" > "$TMP/files"
mkdir -p "$TMP/code"
fail=0
while read -r f; do
  mkdir -p "$TMP/code$(dirname "$f")"
  curl -fsS --retry 3 --max-time 120 -o "$TMP/code$f" "https://cdn.jsdelivr.net/gh/$REPO@$SHA$f" || { echo "下载失败 $f"; fail=1; }
done < "$TMP/files"
[ "$fail" = 0 ] || exit 4
rm -rf "$CODE" && mv "$TMP/code" "$CODE" && rm -rf "$TMP"
echo "代码已放到 $CODE（$(find "$CODE" -type f | wc -l) 个文件）"

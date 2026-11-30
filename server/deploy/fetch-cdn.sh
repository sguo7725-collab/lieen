#!/usr/bin/env bash
# 国内服务器连不上 GitHub 时用：经 jsDelivr CDN 下载 app/ 和 server/ 到 /opt/suisui（不需要 git）。
# 用法：bash fetch-cdn.sh <提交号>      提交号用完整 SHA，避免 CDN 缓存旧分支
# 断点续传：已下载的文件保留在 /opt/suisui-dl/<提交号>，重跑只补缺的；每个文件轮换几个 jsDelivr 节点重试。
set -uo pipefail
SHA=${1:?需要提交号}
REPO=${SUISUI_CDN_REPO:-sguo7725-collab/lieen}
CODE=/opt/suisui
DL=/opt/suisui-dl/$SHA
HOSTS="cdn.jsdelivr.net fastly.jsdelivr.net gcore.jsdelivr.net testingcf.jsdelivr.net"
mkdir -p "$DL/code"

if [ ! -s "$DL/files" ]; then
  for h in data.jsdelivr.com data.jsdelivr.com data.jsdelivr.com; do
    curl -fsSL --max-time 60 "https://$h/v1/packages/gh/$REPO@$SHA?structure=flat" -o "$DL/list.json" && break
    sleep 3
  done
  python3 -c "import json,sys;[print(f['name']) for f in json.load(open(sys.argv[1]))['files'] if f['name'].startswith(('/app/','/server/')) and not f['name'].endswith('.cmd')]" "$DL/list.json" > "$DL/files" || { echo "拿不到文件列表"; exit 3; }
fi

get() { # $1 = /path in repo
  local f=$1 out=$DL/code$1 h
  [ -s "$out" ] && return 0
  mkdir -p "$(dirname "$out")"
  for h in $HOSTS; do
    curl -fsS --max-time 120 -o "$out.part" "https://$h/gh/$REPO@$SHA$f" 2>/dev/null && mv "$out.part" "$out" && return 0
    sleep 1
  done
  rm -f "$out.part"; return 1
}

for pass in 1 2 3 4 5; do
  missing=0
  while read -r f; do get "$f" || missing=$((missing + 1)); done < "$DL/files"
  echo "第 $pass 轮：还差 $missing 个文件"
  [ "$missing" = 0 ] && break
  sleep 10
done
[ "$missing" = 0 ] || { echo "还有 $missing 个文件没下载下来，过几分钟再执行一次（已下载的不会重下）"; exit 4; }

rm -rf "$CODE" && cp -a "$DL/code" "$CODE"
echo "代码已放到 $CODE（$(find "$CODE" -type f | wc -l) 个文件）"

#!/bin/bash
# Sally Enterprise 四宿主压测一键运行
# 用法示例：
#   EMAIL=admin@example.com PASSWORD=xxx MODEL=gpt-4o PROVIDER=openai ./run.sh all
#   VUS=50 DURATION=5m ./run.sh word
set -e
cd "$(dirname "$0")"

: "${EMAIL:?need EMAIL}"; : "${PASSWORD:?need PASSWORD}"

SCEN=${1:-all}
RUN() {
  echo "===================== k6 $1 ====================="
  k6 run "scenarios/$1.js" 2>&1 | tee "results/$1-$(date +%Y%m%d-%H%M%S).txt"
}
mkdir -p results

case "$SCEN" in
  word)    RUN word ;;
  ppt)     RUN ppt ;;
  excel)   RUN excel ;;
  outlook) RUN outlook ;;
  all)     RUN word; RUN ppt; RUN excel; RUN outlook ;;
  *) echo "usage: $0 [word|ppt|excel|outlook|all]"; exit 1 ;;
esac

echo "done. results in ./results/"

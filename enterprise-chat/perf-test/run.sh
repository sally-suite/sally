#!/bin/bash
# Sally Enterprise 四宿主压测一键运行
# 用法示例：
#   EMAIL=admin@example.com PASSWORD=xxx MODEL=gpt-4o PROVIDER=openai ./run.sh all
#   VUS=50 DURATION=5m ./run.sh word
# 多用户模式（EMAIL 始终必填，填账号池任一账号；EMAIL_DOMAIN 是邮箱域名后缀，非服务地址）：
#   EMAIL_PREFIX=k6user USER_COUNT=20 EMAIL_DOMAIN=corp.com EMAIL=k6user1@corp.com \
#     PASSWORD=xxx VUS=20 ./run.sh word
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
  login-storm) RUN login-storm ;;
  all)     RUN word; RUN ppt; RUN excel; RUN outlook ;;
  *) echo "usage: $0 [word|ppt|excel|outlook|login-storm|all]"; exit 1 ;;
esac

echo "done. results in ./results/"

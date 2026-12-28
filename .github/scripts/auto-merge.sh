#!/usr/bin/env bash
# Auto-merge 共享逻辑：对「CI 绿 + CodeRabbit 真实审查完成」的 open PR 自动开启
# squash auto-merge。被 auto-merge.yml（workflow_run）/ auto-merge-on-review.yml
#（check_run，CodeRabbit 审查完成即触发）/ auto-merge-poll.yml（schedule 兜底 +
# 手动触发）三个 workflow 调用。
# - fork 安全：PR 发现用 gh pr list（/commits/{sha}/pulls 不返回 fork PR）。
# - 「真实审查」判定：该 head SHA 上存在 CodeRabbit 的 completed 且非 skipped 的
#   check run——<10 stars 仓库需人工点 Trigger review 或评论 @coderabbitai review；
#   bot actor 触发已被其过滤（实测），故只能人工触发。
# - 审查 check 为 failure 时同样开启 auto-merge，由必过 check 阻止实际合并，留人工处置。
set -euo pipefail
REPO=${REPO:?}
: "${GH_TOKEN:?}"

PRS=$(gh pr list --repo "$REPO" --state open --json number,headRefOid,isDraft \
  --jq '[.[] | select(.isDraft == false)] | map("\(.number) \(.headRefOid)") | .[]')
if [ -z "$PRS" ]; then
  echo "无 open 非草稿 PR"
  exit 0
fi
while read -r PR SHA; do
  [ -n "$PR" ] || continue
  RUNS=$(gh api "repos/$REPO/commits/$SHA/check-runs" --jq \
    '{verify: ([.check_runs[] | select(.name == "verify")] | last | .conclusion // ""),
      reviewed: ([.check_runs[] | select(.name == "CodeRabbit" and .status == "completed" and .conclusion != "skipped")] | length)}')
  VERIFY=$(jq -r .verify <<<"$RUNS")
  REVIEWED=$(jq -r .reviewed <<<"$RUNS")
  if [ "$VERIFY" = "success" ] && [ "$REVIEWED" -ge 1 ]; then
    # 已开启 auto-merge 时 gh 报错，属幂等噪音
    gh pr merge --auto --squash --delete-branch --repo "$REPO" "$PR" \
      && echo "PR #$PR：CI 绿 + 真实审查完成，已开启 auto-merge" \
      || echo "PR #$PR：开启失败（可能已开启/已合并），跳过"
  else
    echo "PR #$PR：verify=$VERIFY reviewed=$REVIEWED，未满足（等待人工触发审查），跳过"
  fi
done <<< "$PRS"

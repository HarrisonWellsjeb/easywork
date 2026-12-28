# Auto-merge 共享逻辑：对「CI 绿」的 open PR 自动开启 squash auto-merge。
# 被 auto-merge.yml（workflow_run，CI 完成立即触发）与 auto-merge-poll.yml
#（schedule 兜底 + 手动触发）调用。
# - fork 安全：PR 发现用 gh pr list（/commits/{sha}/pulls 不返回 fork PR），
#   workflow_run / schedule 事件在 base 仓库上下文执行，GITHUB_TOKEN 可写。
# - CodeRabbit AI 审查已停用（.coderabbit.yaml auto_review.enabled: false，
#   试用配额约 1 次/小时不够用）；如重新启用，需在此恢复审查完成判定。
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
  VERIFY=$(gh api "repos/$REPO/commits/$SHA/check-runs" \
    --jq '[.check_runs[] | select(.name == "verify")] | last | .conclusion // ""')
  if [ "$VERIFY" = "success" ]; then
    # 已开启 auto-merge 时 gh 报错，属幂等噪音
    gh pr merge --auto --squash --delete-branch --repo "$REPO" "$PR" \
      && echo "PR #$PR：CI 绿，已开启 auto-merge" \
      || echo "PR #$PR：开启失败（可能已开启/已合并），跳过"
  else
    echo "PR #$PR：verify=$VERIFY，未满足，跳过"
  fi
done <<< "$PRS"

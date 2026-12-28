---
name: mr-flow
description: 任务/缺陷修复完成后的完整 MR 提交流程：commit 门禁、git 提交、创建 MR、Teambition 任务留痕评论与状态流转、评审意见处理与缺陷归档。用户要求提交代码、提 MR、处理 MR 评审意见时使用。
metadata:
  required-tools: gl_merge_members, gl_list_commits, gl_create_mr, tb_get_task, tb_resolve_user_id, tb_add_task_comment, tb_update_task_status, tb_update_defect_reason, gl_mr_threads, gl_reply_thread, review_check_report
---

# MR 全流程

1. 'gl_merge_members' 列出可评审人，交给用户选定，拿到其 id。
2. agent 本地完成 git commit / push（commit 前先过 commit-gate 门禁：写 review 报告 + 'review_check_report' 校验）。
3. 'gl_create_mr' 创建合并请求：
   - MR 标题必须包含全部关联任务短编号（格式如 'LTNQ-1234 修复xxx'，多个空格分隔 'LTNQ-1234 LTNQ-5678 xxx'）。部署了状态联动组件（webhook）时，按 MR 标题提取短编号，MR 合并后这些任务会被自动流转状态。
   - 多 commit 时先用 'gl_list_commits' 拉取列表，在 title/description 里汇总。
   - 'projectId' 从 'git remote get-url origin' 推导。
4. MR 留痕：对每个关联任务调用 'tb_add_task_comment' 发评论，格式：
   - '**MR**: [!iid](web_url)'
   - '**分支**：<source_branch>'
   - '**合并人**：@<name>'

   字段取 'gl_create_mr' 返回的 'web_url' / 'iid' / 'source_branch' / 'assignee.name'。'@' 提及必须在 'mentionUserIds' 里透传其 Teambition userId——用 'tb_resolve_user_id' 把姓名解析为 userId，或取 'tb_get_task' 返回的 executorId；仅当被 at 的人不是合并人时，才在正文相应位置 at。

5. 'tb_update_task_status' 把每个关联任务流转到'待合并'（MR 提交后的常规动作；部署了状态联动组件时，也可依赖 MR 合并后自动流转，二选一）。
6. 评审意见处理：'gl_mr_threads' 拉取线程 → 逐条修复（agent 改码、push）→ 'gl_reply_thread' 回复并 resolve。
7. 缺陷归档：fix 类修复完成 → 'tb_update_defect_reason' 回写根因与修复方案。

---
name: commit-gate
description: commit 前门禁编排：对 staged 改动做 code review、报告写入 .yunqudev/reviews/、review_check_report 校验覆盖与 P0/P1/TDD、按公司规范组装 commit message。执行 git commit 提交 easywork 相关改动前使用。
metadata:
  required-tools: review_check_report
---

# commit 门禁编排

1. 'git add' 暂存变更。
2. 'git diff --cached --name-only' 拿到 staged 文件列表。
3. 对代码做 review。
4. agent 把报告 Write 到项目 '.yunqudev/reviews/' 目录（JSON，结构同 'review_check_report' 的入参 'report'）。
5. 'review_check_report' 预检：'stagedFiles' 与 'report' 显式传入；前端项目需附 tdd 证据或豁免。
6. agent 按公司规范直接组装 commit message 并执行 'git commit'（格式模板见下）。commit 格式由项目的 husky + commit-msg lint 兜底校验。

**commit message 格式模板**：首行 '<emoji> <type>: <ticket> <subject>'，可选 body 与 footer（含 TB-LINK），各段空行分隔。type 映射：dev → emoji '✨'（功能开发）、fix → emoji '🐛'（缺陷修复）。footer 任务链接格式：'TB-LINK: <taskLink>'。

'review_check_report' 只校验不拦截，是否遵守由 agent / 团队约定。

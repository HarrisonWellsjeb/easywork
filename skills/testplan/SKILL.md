---
name: testplan
description: 按 Teambition 测试计划执行用例联动：拉取执行用例、自动化/手工验证后回写用例状态、上传截图日志、失败提缺陷并关联用例。用户要求执行/回归测试计划、验证迭代用例时使用。
metadata:
  required-tools: tb_list_testplans, tb_get_testplan_cases, tb_create_task, tb_add_task_comment, tb_link_testcase_defect, tb_add_testcase_comment, tb_update_testcase_status
---

# 测试计划与执行用例联动

- 定位与查询：'tb_list_testplans' 查项目测试计划 → 'tb_get_testplan_cases' 按 module/statuses/executorId/caseIds 筛选执行用例（大计划默认 includeLinks=false，按需开启并发拉取关联缺陷）。
- 执行与报告：用例执行引擎由宿主项目自定（playwright / agent browser / 手工均可，工具层不绑定）；执行结束后把结果写入 `.yunqudev/e2e/<runId>/report.json`（schema 见同目录 REPORT_SCHEMA.md），每步无论通过失败都记录 actual 与 evidence（截图/日志相对路径），引擎支持时录制视频并记录 result.video 与每步 videoOffsetMs（截图易错过时机，视频为连续证据，回放可定位到步），通过结果填 verification（判定依据），failed/broken 填 failure.classification（bug/environment/flaky/test-error/product-change 归因路由），并生成 summary.md 人读摘要；随后跑 `npx easywork-e2e-report <run目录>` 产出同目录 report.html（附件相对路径引用、无 base64，AI 可直接读；整个 run 目录即交付物，分享时自行压缩，双击 report.html 即看）。
- 失败提缺陷与回写（按归因路由，environment/flaky 不提缺陷仅留报告）：bug 归因用 'tb_create_task' 创建缺陷 → 'tb_add_task_comment' 用 files[].filePath 上传报告与截图/视频/日志附件（默认不传 mentionUserIds 防钉钉私信骚扰） → 'tb_link_testcase_defect' 关联用例与缺陷（若返回 task_objectlink_fallback 降级，建议同步用 'tb_add_testcase_comment' 记录缺陷短号与链接） → 'tb_update_testcase_status' 流转用例状态（可用 list=true 先查状态清单）→ 把缺陷短号/链接回填 report.json 的 failure.defect 形成闭环。

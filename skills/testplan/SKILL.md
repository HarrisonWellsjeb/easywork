---
name: testplan
description: 按 Teambition 测试计划执行用例联动：拉取执行用例、自动化/手工验证后回写用例状态、上传截图日志、失败提缺陷并关联用例。用户要求执行/回归测试计划、验证迭代用例时使用。
metadata:
  required-tools: tb_list_testplans, tb_get_testplan_cases, tb_create_task, tb_add_task_comment, tb_link_testcase_defect, tb_add_testcase_comment, tb_update_testcase_status
---

# 测试计划与执行用例联动

- 定位与查询：'tb_list_testplans' 查项目测试计划 → 'tb_get_testplan_cases' 按 module/statuses/executorId/caseIds 筛选执行用例（大计划默认 includeLinks=false，按需开启并发拉取关联缺陷）。
- 失败提缺陷与回写：'tb_create_task' 创建缺陷 → 'tb_add_task_comment' 用 files[].filePath 上传截图/日志附件（默认不传 mentionUserIds 防钉钉私信骚扰） → 'tb_link_testcase_defect' 关联用例与缺陷（若返回 task_objectlink_fallback 降级，建议同步用 'tb_add_testcase_comment' 记录缺陷短号与链接） → 'tb_update_testcase_status' 流转用例状态（可用 list=true 先查状态清单）。

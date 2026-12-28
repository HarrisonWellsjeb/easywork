---
name: batch-defect-fix
description: 一句自然语言批量修复迭代内我名下缺陷：定位项目、TQL 圈选任务、按改动面分组、每组独立 worktree 并行完成 修复+单 commit+单 MR、逐任务留痕与根因回写。用户说「批量修复某迭代的缺陷」类需求时使用。
metadata:
  required-tools: tb_list_my_projects, tb_search_sprints, tb_query_tasks, tb_get_task, review_check_report, gl_create_mr, gl_mr_threads, gl_reply_thread, tb_resolve_user_id, tb_add_task_comment, tb_update_defect_reason, tb_update_task_status
---

# 批量缺陷修复（同改动面多任务一次修复）

用户一句自然语言即可起步（如「批量修复 6.1.0 迭代的缺陷」），全程无需任务短编号：

1. 定位项目：'tb_list_my_projects' 列当前登录人参与的项目（含 uniqueIdPrefix）。注意 TB 项目与 git 仓库解耦：同一代码库不同时期的任务可能在不同的 TB 项目（新旧项目并存，历史迭代的任务在旧项目里）。多个候选时用 'tb_search_sprints' 在各候选项目里搜迭代名，命中的那个才是目标项目；仍歧义才让用户选定一次。
2. 圈选：'tb_search_sprints' 按迭代名模糊查（用户说 610 / 6.1.0 直接作 q）拿 sprintId；'tb_query_tasks' 传 q='sprintId = <id> AND isDone = false AND sfcId = <缺陷类型id>'（sfcId 取返回 sfcTypes 中的缺陷类型）、onlyMine=true 与 statuses='待处理,修复中,重新打开' 拉我名下待修清单（返回自带 tbId）。不要只靠 isDone = false——它会混入「已修复未打包/开发完成」等流转后未关闭任务；statuses 按流程节点名精确过滤，返回附 statusFilter 报告（节点清单与滤除数，供核对口径）。
3. 分组：读任务 content/note（'tb_get_task' 支持逗号分隔批量查）后按「改动面」分组，分组键两种：同根因（一个根因引发的 1..n 个任务），或同一 UI 容器（同一页面/Modal/Drawer/组件——样式与逻辑问题可混合，改动落在同一处即成组）。不要按功能模块分组——模块粒度太大，同模块的问题可能分布在不同页面、根因各异。一组 = 一个 commit = 一个 MR：改动聚在一个小而完整的可评审面里，组数可以多。改动面可以跨仓库（前端 / 后端 / parsers 各改一部分）：仍是一组，只是落地到多个仓库。
4. 修复与提交（每组一个 worktree，并行隔离）：多组时不做单工作区分支轮转（单线程、评审交叉易乱），每组开独立工作区：
   'git worktree add ../<项目名>-<主tbId> -b fix-<迭代版本>-<主tbId> origin/release-<迭代版本>'
   分支命名遵循项目规范 '<type>-<迭代版本>-<短编号>'（如 fix-6.1.0-OYUZ-659；dev 类对称为 dev-6.1.0-OYUZ-1542）：迭代版本段直接取迭代名；组内多个任务时分支只带主短编号（组内首个），其余编号进 commit 与 MR 标题。基底必须用 'origin/release-<迭代版本>'（本地常无该分支，裸名会 invalid reference）；worktree 目录放仓库同级（不嵌套进仓库，避免被 lint / 全文检索递归遍历）。各 worktree 独立完成 修复→门禁（commit-gate）→commit→push→MR→评审修改（'gl_mr_threads' / 'gl_reply_thread'），互不切换等待；'.yunqudev/reviews/' 门禁报告随 worktree 天然隔离；node 项目在 worktree 内重装依赖（pnpm install，store 硬链接很快）；全部合并后 'git worktree remove' 清理。commit 粒度：一组一个 commit（组本身已是根因簇或同容器簇，语义完整），首行 '<ticket>' 位写组内全部短编号（空格分隔），footer 逐任务附 'TB-LINK:'；MR 标题含组内全部短编号——合并后 webhook 按标题批量自动流转。组间改到同一文件时后合并组 rebase 目标分支解冲突（按改动面分组正常不会撞）。仅单组时直接在当前工作区完成，无需 worktree。
   跨仓库组（前端 / 后端 / parsers）：每个涉及的仓库各开一个 worktree、各一分支一 MR，全部 MR 标题带同一批短编号——webhook 聚合门保证同短编号的全部关联 MR 合并后才流转状态（未合并完时每次合并只评论等待清单）；合并顺序按依赖方向（被依赖方先合，如 parsers → 后端 → 前端）；门禁按仓库独立过。
5. 收尾（逐任务，MR 创建后即可开始，不等合并）：'tb_add_task_comment' 留痕 MR 链接（@ 合并人规则同 mr-flow）；跨仓库组的各仓库 MR 由 webhook 聚合门评论逐次留痕（等待清单/最终流转），收尾评论可按需汇总；fix 类用 'tb_update_defect_reason' 回写根因（同组任务共用同一段文案：根因簇写该根因，容器簇写该页面/组件的问题概述；需逐任务区分时按任务回写）；'tb_update_task_status' 逐任务流转'待合并'，或依赖 webhook 合并后自动流转（二选一）。

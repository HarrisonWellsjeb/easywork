---
name: testplan
description: e2e 执行与验证报告：A 测试计划回归（拉 TB 执行用例→执行→回写状态/提缺陷/上传证据）与 B bug 修复后真实环境 ad-hoc 验证（无需 TB 测试计划，截图/视频留证出 report.html 给用户决策）。用户要求执行/回归测试计划、验证迭代用例、验证 bug 是否修好、留证据核验时使用。
metadata:
  required-tools: tb_list_testplans, tb_get_testplan_cases, tb_create_testplan_group, tb_create_testcase, tb_create_task, tb_add_task_comment, tb_link_testcase_defect, tb_add_testcase_comment, tb_update_testcase_status
---

# 测试计划与 e2e 验证

两条入口，共用报告产物（`.yunqudev/e2e/<runId>/`，schema 见同目录 REPORT_SCHEMA.md）与渲染器（`npx easywork-e2e-report <run目录>`）。

## A. 测试计划驱动（回归/执行测试用例）

- 定位与查询：'tb_list_testplans' 查项目测试计划 → 'tb_get_testplan_cases' 按 module/statuses/executorId/caseIds 筛选执行用例（大计划默认 includeLinks=false，按需开启并发拉取关联缺陷）。
- 建分组与补用例：'tb_create_testplan_group' 按需建一级/多级分组（默认幂等复用同名分组）→ 'tb_create_testcase' 传 testplanId 与 commongroupId 创建执行用例（支持 P0~P3 与 executorId="me"）。
- 执行与报告：用例执行引擎由宿主项目自定（playwright / agent browser / 手工均可，工具层不绑定）；执行结束后把结果写入 `.yunqudev/e2e/<runId>/report.json`（schema 见同目录 REPORT_SCHEMA.md），每步无论通过失败都记录 actual（判定可审计）；截图只留关键位置（关键断言点、失败现场），失败截图在 result.attachments 对应图片项上用 annotations 圈选问题位置（归一化 0~1 坐标 + label）；视频是必要证据——录整 run 一段共享录屏即可，每个用例记 result.video（共享时填 startMs）与每步 videoOffsetMs（回放可定位到步），人工执行免录，管理台会拒绝缺视频的 agent 报告；通过结果填 verification（判定依据），failed/broken 填 failure.classification（bug/environment/flaky/test-error/product-change 归因路由），并生成 summary.md 人读摘要；随后跑 `npx easywork-e2e-report <run目录>` 产出同目录 report.html（附件相对路径引用、无 base64，AI 可直接读；整个 run 目录即交付物，分享时自行压缩，双击 report.html 即看）。
- 证据链入库（部署了 easywork 管理台 apps/console 时）：`e2e_upload_report`（runDir, visibility）把 report.json 与 attachments/ 整体上报入库，重复上报按 runId 覆盖修正；`visibility=public` 才出现在公网 e2e 追踪展示（需 MCP env 注入 EASYWORK_CONSOLE_URL / EASYWORK_CONSOLE_TOKEN，未配置时工具返回配置指引，跳过入库不影响本地交付）。
- 环境整包核对（QueryX 整包部署环境）：开跑前按下方「环境整包核对」节取期望值、登环境实测比对，结论入 report.json 的 env.package。
- 失败提缺陷与回写（按归因路由，environment/flaky 不提缺陷仅留报告）：bug 归因用 'tb_create_task' 创建缺陷 → 'tb_add_task_comment' 用 files[].filePath 上传报告与截图/视频/日志附件（正文 @ 谁——如修复人/合并人——就必须把对方 Teambition userId 传进 mentionUserIds：正文纯 @ 文本不生效、也不触发钉钉私信；userId 用 'tb_resolve_user_id' 按姓名解析；无人需要 @ 才省略该参数） → 'tb_link_testcase_defect' 关联用例与缺陷（若返回 task_objectlink_fallback 降级，建议同步用 'tb_add_testcase_comment' 记录缺陷短号与链接） → 'tb_update_testcase_status' 流转用例状态（可用 list=true 先查状态清单）→ 把缺陷短号/链接回填 report.json 的 failure.defect 形成闭环。

## B. ad-hoc 验证（bug 修复后真实环境核验，无需测试计划/用例）

- 入口：用户给 URL / 缺陷短号 / 口头描述场景（如「验证 OYUZ-456 修好没」），不要求任何 TB 测试计划上下文；报告 origin=ad-hoc、testplan 留空，每个验证点一条 result，caseId 用自造稳定 slug（复跑保持一致，如 `verify-checkout-500`），expected 写修复后预期、actual 写真实环境观察。
- 执行与证据：引擎由宿主项目自定（不绑定）；按修复预期在真实环境逐点验证，每个验证点留关键位置截图（失败点用 annotations 圈选问题位置）与视频（必要证据，整 run 一段共享录屏即可，逐点记 startMs/videoOffsetMs）——证据是给用户做决策的，宁精勿多；有缺陷短号时 'tb_query_tasks' 取任务详情对齐验收口径。
- 环境整包核对（QueryX 整包部署环境）：开跑前按下方「环境整包核对」节核对所装整包与组件镜像，结论入 report.json 的 env.package。
- 决策与回写：report.html 交用户决策，不代替用户关闭/重开缺陷；验证通过且用户确认 → 'tb_update_task_status' 流转缺陷、'tb_add_task_comment'（files[].filePath）把 report.html 与截图/视频贴到缺陷留痕；验证失败 → 'tb_add_task_comment' 回写失败证据（含失败步骤与 offset），缺陷保持打开并 @ 修复人——必须把修复人 Teambition userId 传 mentionUserIds（'tb_resolve_user_id' 按姓名解析），钉钉私信才会通知到本人。
- 证据链留存（部署了 easywork 管理台时）：验证完成后 `e2e_upload_report` 上报 run 目录；用户确认通过的核验报告可用 `visibility=public` 供公网追踪页展示，其余保持 internal。

## 环境整包核对（QueryX 整包部署，A/B 通用）

目标环境跑在 Jenkins 打包的 QueryX 整包上时，开跑前核对「装的是哪个整包、组件镜像有没有被换过、是不是整包」，结论写 report.json 的 `env.package`（schema 见同目录 REPORT_SCHEMA.md）：

- 期望值自取（零 Jenkins 配置）：整包仓库固定 `http://10.0.0.162:9000/queryx`（MinIO S3，匿名可读可列）——`curl "http://10.0.0.162:9000/queryx?list-type=2&prefix=Testing/<version>/"` 列出该版本全部构建文件与时间戳 → 按文件名时间戳取各架构最新一套（arm 与 x86 构建时间相差几分钟属正常）→ 只下载 `config-<version>-<ts>.tgz`（约 18KB）解包：`build_info` 给出 `Package: <分支>-<commit>` 与各组件镜像 ID（即期望值），`queryx.env` 给出各组件 repo:tag；GB 级主包不下载，且 S3 ETag 是分片哈希、不能当整包 md5 用。
- 环境实测：登目标环境（ssh/docker）取实际安装——`docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}'` 的 IMAGE ID 与 build_info 期望逐组件比对；组件别名对照：build_info 的 `query_ob_mysql` 对应 queryx.env 的 `OCEANBASE_IMAGE/TAG`，其余去 `query_` 前缀大写（如 `query_icarus`→`ICARUS_IMAGE/TAG`）。
- 比对与上报：逐组件把 expected/actual/match 写进 `env.package.verify`（被换的组件 note 写明「镜像被手动替换，非整包内镜像」）；整包记录（name/version/buildTime/packageUrl/md5）原样 `POST /api/e2e/packages` 登记管理台（token 同 `e2e_upload_report`，幂等可覆盖）；从 Package 行解出分支与 commit 回填 `env.gitBranch`/`env.gitCommit`（GitLab 项目路径已知时拼 commitUrl）；核对不一致时失败归因倾向 environment 并在报告显著标注，避免把环境问题错提成产品缺陷。

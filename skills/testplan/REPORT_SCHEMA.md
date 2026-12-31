# e2e 执行报告 schema（v1）

`.yunqudev/e2e/<runId>/report.json` 的数据契约。消费方：宿主 agent 写入、e2e 平台聚合（caseId 为跨 run 稳定主键）、Allure 等过渡可视化导出。

## 设计原则

- **引擎无关**：执行引擎（playwright / agent browser / 手工 / 其他）只作为 `engine.type` 元数据，约定不绑定任何引擎。
- **一个 run 一个目录**：`report.json + report.html + summary.md + attachments/` 即完整交付物（分享自行压缩）；趋势/flaky 由平台侧按 `caseId` 聚合多次 run 得到。
- **actual 全状态**：无论通过/失败，每一步都记录 `actual`——通过的判定必须可审计（防 AI 假通过）。
- **视频必要、截图关键**：视频是必要证据——截图会错过时机，agent/ci 执行必须录（playwright context 录制 / 宿主录屏 / 整 run 一段共享均可，用例记 `startMs`），人工执行免；截图只留关键位置（关键断言点、失败现场），不再每步必配，过程回放走视频；失败截图必须用 `annotations` 圈选问题位置。
- **归因仅挂失败**：`failure.classification` 回答「为什么失败、是谁的问题」，枚举全是失败原因，通过的结果无此语义；通过结果用 `verification` 记录判定依据。
- **版本化**：加字段不动语义 = minor；破坏性变更 = 升 `version` 并提供转换器。

## 目录布局

```
.yunqudev/e2e/<runId>/          # runId: YYYYMMDD-HHmmss-<4位随机>
├── report.json                 # 本 schema
├── summary.md                  # 人读摘要（通过率、失败清单+归因+缺陷短号）
└── attachments/                # 截图 / 视频 / console / trace，报告内引用相对路径
```

## 字段定义

### 顶层

| 字段                       | 类型     | 必填 | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------- | -------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                  | `1`      | ✓    | schema 大版本                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `runId`                    | string   | ✓    | 与目录名一致，全局唯一                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `origin`                   | enum     |      | `testplan`（默认，测试计划驱动）/ `ad-hoc`（bug 修复后真实环境核验等临时验证，无 TB 测试计划上下文）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `title`                    | string   |      | 本次执行的人类可读标题                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `runner`                   | object   | ✓    | `{ kind: 'agent'\|'human'\|'ci', name? }` 谁发起                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `engine`                   | object   | ✓    | `{ type: string, config? }` 实际执行引擎，type 自由字符串（`playwright` / `agent-browser` / `manual` / …）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `env`                      | object   |      | `{ baseUrl?, gitBranch?, gitCommit?, commitUrl?, os?, package?, extra? }`；`commitUrl` = 提交 web 链接（GitLab/GitHub），管理台版本列跳转用；`package` = 环境整包（见下）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `startedAt` / `finishedAt` | ISO 8601 | ✓    | run 起止                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `durationMs`               | number   | ✓    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `testplan`                 | object   |      | `{ projectId, testplanId, name?, url? }` 来源 TB 测试计划；`projectId` = TB 项目 ObjectId（24 位十六进制，非短编号——管理台用例跳转链接由 projectId+testplanId 构造）；`url` = 计划 web 链接（agent 有则回填，缺省由 ID 构造 `www.teambition.com/project/{projectId}/testplan/{testplanId}`）                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `env.package`              | object   |      | 环境整包核对：`{ name, version, buildTime, jobUrl?, buildNumber?, packageUrl?, md5?, verify? }`。`packageUrl`/`md5` 为 Jenkins 打包记录的按架构/组件分布（原样透传）；`verify` = 开跑前对真实环境核对的结果：`{ intact?, items: [{ component, expected, actual, match, note? }] }`（逐组件比对 md5 / 镜像 digest / 包完整性，`intact=false` 表示环境与整包不一致——镜像被替换、散装拼装等）。整包记录由 agent 核对时自取登记：整包仓库匿名 LIST 取最新构建 → 下载 config 包解 `build_info`/`queryx.env` 得期望镜像 ID → 登环境 `docker images` 实测逐组件比对（流程见 testplan SKILL「环境整包核对」），核对后随 run 上报 `env.package` 并顺带 `POST /api/e2e/packages` 登记（幂等；Jenkins 侧推送为可选替代） |
| `summary`                  | object   | ✓    | `{ total, passed, failed, broken, skipped }` 计数；比率类派生值（passRate 等）由消费方计算，不落盘                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `results`                  | Result[] | ✓    | 每执行用例一条                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `runErrors`                | string[] |      | run 级故障（如中途失去登录态），**不占用例计数**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### Result（单用例）

| 字段                                    | 类型     | 必填    | 说明                                                                                                                                                                       |
| --------------------------------------- | -------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `caseId`                                | string   | ✓       | 稳定用例标识：`testplan` 来源为 TB 执行用例 ID（`tb_get_testplan_cases` 返回的 `id`）；`ad-hoc` 来源自造 slug（如 `verify-checkout-500`，复跑保持一致）。跨 run 聚合键     |
| `title`                                 | string   | ✓       |                                                                                                                                                                            |
| `groupPath`                             | string[] |         | TB 分组路径快照                                                                                                                                                            |
| `priority`                              | number   |         | TB 优先级原值（0=P0…）                                                                                                                                                     |
| `precondition`                          | string   |         | TB 前置条件快照（报告自包含，离开 TB 可读）                                                                                                                                |
| `status`                                | enum     | ✓       | `passed` / `failed` / `broken` / `skipped`（见下）                                                                                                                         |
| `startedAt` / `durationMs` / `attempts` |          |         | `attempts > 1` 且最终 passed 是 flaky 信号                                                                                                                                 |
| `steps`                                 | Step[]   | ✓       | 对齐 TB 用例步骤，每步一结果                                                                                                                                               |
| `verification`                          | object   |         | `{ method, notes? }` 通过判定依据，见下                                                                                                                                    |
| `failure`                               | object   |         | 仅 `failed`/`broken` 出现，见下                                                                                                                                            |
| `video`                                 | object   | agent ✓ | `{ path, startMs? }` 用例级视频证据（必要证据，`skipped` 免、人工执行免）；整 run 共享一段录屏时 `startMs` 为本用例起点（ms），独立视频（如 playwright per-context）缺省 0 |
| `flowStatus`                            | object   |         | `{ from?, to }` TB 工作流流转留痕                                                                                                                                          |
| `attachments`                           | object[] |         | `{ name, path, type, annotations? }`，path 相对本目录；图片项可带 `annotations` 圈选标注（见下）                                                                           |
| `labels`                                | string[] |         | 自由标签（如 `smoke`）                                                                                                                                                     |

### Step（单步骤）

| 字段                | 类型     | 说明                                                                      |
| ------------------- | -------- | ------------------------------------------------------------------------- |
| `index`             | number   | 步骤序号                                                                  |
| `desc` / `expected` | string   | TB 步骤快照                                                               |
| `actual`            | string   | **实际观察值——通过/失败都必须填**                                         |
| `status`            | enum     | `passed` / `failed` / `blocked`（前步失败无法执行）/ `skipped`            |
| `evidence`          | string[] | 关键位置截图/日志相对路径（断言点、失败现场，非每步必配；过程回放走视频） |
| `videoOffsetMs`     | number   | 该步骤在本用例视频内的时刻；回放定位 = `video.startMs + videoOffsetMs`    |

### 截图标注（annotations）

挂在 `result.attachments[]` 的图片项上，步骤 `evidence` 按路径引用同一张图：

| 字段    | 类型   | 必填 | 说明                                                           |
| ------- | ------ | ---- | -------------------------------------------------------------- |
| `x`/`y` | number | ✓    | 圈选框左上角，相对图片宽高归一化 0~1（左上原点，与分辨率无关） |
| `w`/`h` | number | ✓    | 圈选框宽高，同上归一化                                         |
| `label` | string |      | 圈选说明（如「库存显示 -1」），渲染在框上                      |
| `color` | string |      | 框色 CSS 值，缺省警示红                                        |

- **失败截图必须标注**问题位置（圈选 + label），通过截图不标。
- 坐标归一化到 0~1，渲染器按百分比叠框，图片任意缩放不失配。

### 状态机

| status    | 含义                               | 责任方 |
| --------- | ---------------------------------- | ------ |
| `passed`  | 实际符合预期                       | —      |
| `failed`  | 实际不符预期（产品行为问题）       | 产品   |
| `broken`  | 没跑起来（环境/工具/鉴权故障）     | 基建   |
| `skipped` | 未执行（阻塞、筛选外、前置不满足） | —      |

`failed` 与 `broken` 必须分开：环境抖动计入质量数据会把基建问题画成质量下降。

### verification（通过判定的审计）

| 字段     | 说明                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| `method` | `dom`（选择器/程序化断言）/ `visual`（agent 浏览器视觉判断）/ `api`（接口校验）/ `manual` / 其他自由字符串 |
| `notes`  | 判定细节（如断言了哪个元素/字段）                                                                          |

`dom`/`api` 的通过可信度高；`visual`/`manual` 的通过建议抽查 evidence。

### failure（仅 failed/broken）

| 字段                       | 说明                                                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reason`                   | 一句话失败现象（如 `POST /api/checkout → 500`）                                                                                                                                                             |
| `classification.category`  | `bug`（产品缺陷→提 TB 缺陷）/ `environment`（测试环境问题→不提缺陷）/ `flaky`（偶发→重跑观察，不提缺陷）/ `test-error`（用例过期或 agent 执行错→修用例）/ `product-change`（需求已改、用例未跟上→更新用例） |
| `classification.reasoning` | agent 判定依据，人可审计                                                                                                                                                                                    |
| `classification.citations` | 支撑引用（日志行、MR 链接等）                                                                                                                                                                               |
| `defect`                   | 回写后回填 `{ tbTaskId, shortId, url }`，形成报告↔TB 闭环                                                                                                                                                   |

classification 是执行时的**路由开关**（提缺陷/重跑/改用例/忽略），可视化时区分「产品问题 vs 基建问题 vs 用例债」三维度。

## 示例

```json
{
  "version": 1,
  "runId": "20261228-143025-a1b2",
  "title": "OYUZ 迭代回归 e2e",
  "runner": { "kind": "agent", "name": "claude-code" },
  "engine": { "type": "agent-browser" },
  "env": {
    "baseUrl": "https://stg.example.com",
    "gitBranch": "main",
    "gitCommit": "a1b2c3",
    "os": "darwin/arm64"
  },
  "startedAt": "2026-12-28T14:30:25Z",
  "finishedAt": "2026-12-28T14:32:37Z",
  "durationMs": 132000,
  "testplan": {
    "projectId": "6a4dc311389ccdef3cc7baac",
    "testplanId": "6b2ba50e05e01d4e9f1b42a4",
    "name": "12月回归"
  },
  "summary": { "total": 12, "passed": 9, "failed": 2, "broken": 1, "skipped": 0 },
  "results": [
    {
      "caseId": "6789…",
      "title": "结账流程-优惠券抵扣",
      "groupPath": ["交易", "结账"],
      "priority": 0,
      "precondition": "购物车含 1 件满减商品",
      "status": "passed",
      "startedAt": "2026-12-28T14:31:00Z",
      "durationMs": 42000,
      "attempts": 1,
      "steps": [
        {
          "index": 1,
          "desc": "进入结算页",
          "expected": "订单金额显示优惠后价格",
          "actual": "页面显示 ¥270.00（原价 ¥300）",
          "status": "passed",
          "evidence": ["attachments/checkout-total.png"]
        }
      ],
      "verification": { "method": "dom", "notes": "断言 .total 元素 textContent" },
      "video": { "path": "attachments/run-recording.webm", "startMs": 32000 },
      "flowStatus": { "to": "通过" },
      "attachments": [
        { "name": "结算页截图", "path": "attachments/checkout-total.png", "type": "image/png" }
      ],
      "labels": ["smoke"]
    },
    {
      "caseId": "6790…",
      "title": "结账流程-库存不足提示",
      "groupPath": ["交易", "结账"],
      "priority": 1,
      "status": "failed",
      "durationMs": 60000,
      "attempts": 1,
      "steps": [
        {
          "index": 1,
          "desc": "提交超库存数量订单",
          "expected": "提示「库存不足」且不创建订单",
          "actual": "无提示，创建成功且库存为负",
          "status": "failed",
          "evidence": ["attachments/oversell.png"],
          "videoOffsetMs": 18000
        }
      ],
      "failure": {
        "reason": "库存校验缺失，超卖",
        "classification": {
          "category": "bug",
          "reasoning": "合法路径触发，后端未校验库存下限，本次执行无相关前端改动",
          "citations": ["attachments/console.log"]
        },
        "defect": {
          "tbTaskId": "67123",
          "shortId": "OYUZ-456",
          "url": "https://www.teambition.com/task/67123"
        }
      },
      "video": { "path": "attachments/run-recording.webm", "startMs": 18000 },
      "flowStatus": { "from": "执行中", "to": "未通过" },
      "attachments": [
        {
          "name": "超卖截图",
          "path": "attachments/oversell.png",
          "type": "image/png",
          "annotations": [{ "x": 0.58, "y": 0.32, "w": 0.34, "h": 0.1, "label": "库存显示 -1" }]
        },
        { "name": "执行录屏", "path": "attachments/run-recording.webm", "type": "video/webm" }
      ]
    }
  ],
  "runErrors": []
}
```

## 平台消费指引

- **聚合键**：`(testplanId, caseId)`（ad-hoc 无 testplanId 时单列）；同一 caseId 跨 run 序列 → 通过率趋势、flaky 率（`attempts > 1` 或跨 run 交替通过/失败）。
- **ad-hoc 报告**：`origin=ad-hoc` 的 run 是「给用户决策的证据包」——bug 修复验证通过/失败明细、缺陷关联与回写留痕；平台侧按 origin 区分回归流水与临时验证两类数据源，避免临时验证稀释回归通过率统计。
- **Allure 导出（过渡可视化，免费）**：Allure Report 2/3 为 Apache-2.0 开源（收费的是 TestOps 测试管理平台，不在本方案内）。`results[] → {uuid}-result.json` 纯机械映射：`status` 五态直映、`steps`/`attachments`/`labels` 同构、`caseId → testCaseId`、`defect → links[type=issue]`，`allure generate` 即出静态报告。
- **视频回放定位**：`result.video.startMs + step.videoOffsetMs`，渲染器直接 seek 到出错瞬间。
- **视频门禁**：hub 校验拒绝 agent/ci 执行且非 skipped 但缺 `video.path` 的报告（人工执行免）。
- **截图标注渲染**：`attachments[].annotations` 按 0~1 归一化坐标百分比叠框（easywork-e2e-report 与管理台已内置）；失败截图无标注视为证据不完整，聚合侧可据此提示。
- **本地人读**：`npx easywork-e2e-report <run目录>` 生成 `report.html`（easywork-mcp bin）。附件（截图/视频/日志）一律相对路径引用、不内联 base64——HTML 本体保持 AI 可读（agent/LLM 直接读文件时上下文干净），打开需 attachments/ 在同目录；`summary.md` 为纯文本摘要。e2e 平台建成前以 run 目录为标准交付物，建成后直接消费 `report.json`。

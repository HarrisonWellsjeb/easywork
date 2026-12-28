# easywork-skills

easywork 场景编排 **skills 约定**的分发包：SKILL.md 场景集（MR 流程 / commit 门禁 / 批量缺陷修复 / 测试计划 / Figma 路由 / 附件落盘）+ 各宿主安装器。

约定与实现分离——SKILL.md 只依赖工具名与语义契约（见 [TOOL_CONTRACT.md](../../skills/TOOL_CONTRACT.md)），配 [easywork-mcp](../mcp) 或任何兼容实现使用。

## 安装

```bash
npx easywork-skills install                    # 装进当前项目全部宿主目录（默认）
npx easywork-skills install --host claude      # 只装 Claude Code
npx easywork-skills install --global           # 装到用户级目录（~/.claude/skills 等）
npx easywork-skills list                       # 列出全部场景
```

写入的宿主目录：Claude Code `.claude/skills`、Codex `.codex/skills`、Cursor `.cursor/skills`、opencode `.opencode/skills`、Agent Skills 通用 `.agents/skills`（多家宿主共用）。幂等，重复安装覆盖同名场景。

装好后各宿主 agent 获得**原生渐进披露**：场景 description 常驻上下文，命中场景才读 SKILL.md 全文。

## 与 easywork-mcp 的关系

| 通道                    | 内容               | 适用                                                     |
| ----------------------- | ------------------ | -------------------------------------------------------- |
| 本包（skills 目录）     | 场景全文           | 已装 skills 的宿主，原生触发                             |
| `guide_flow(name)` 工具 | 同一全文           | 只装了 easywork-mcp 的宿主（tools 是唯一全宿主必达通道） |
| initialize instructions | 场景索引（一句话） | 全部（宿主普遍截断 instructions，不能承载全文）          |

三者同源于仓库根 `skills/`，不存在双份维护。

## 发布

bump `apps/skills/package.json` 版本 → `git tag skills-v<版本>` 并 push，由 `.github/workflows/publish-skills.yml`（Trusted Publishing / OIDC）自动发布。npm 侧一次性预注册 trusted publisher（Workflow filename: `publish-skills.yml`，Package name: `easywork-skills`）。

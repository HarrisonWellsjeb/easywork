---
name: easywork site
description: 安静的指挥台——Apple 式留白的壳，里面是一间 Linear/Notion 式的研发操作间
colors:
  primary: "#0071e3"
  secondary: "#5e6ad2"
  link-dark: "#4da3ff"
  status-done: "#4cb782"
  status-progress: "#f2994a"
  danger: "#e5484d"
  ink: "#1d1d1f"
  ink-muted: "#6e6e73"
  ink-faint: "#86868b"
  bg: "#ffffff"
  bg-alt: "#f5f5f7"
  panel: "#08090a"
  panel-raised: "#131316"
  panel-line: "#26272b"
  panel-ink: "#e8e8ea"
  panel-muted: "#8a8f98"
  hairline: "rgba(0, 0, 0, 0.08)"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "clamp(40px, 5.6vw, 68px)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  label-mono:
    fontFamily: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
  docs-h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "21px"
    fontWeight: 700
  docs-h3:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "15.5px"
    fontWeight: 600
  docs-body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.8
  docs-table:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "12.5px"
  docs-toc:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "13px"
  docs-chip:
    fontFamily: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace"
    fontSize: "11.5px"
  docs-action:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Noto Sans SC', sans-serif"
    fontSize: "11px"
rounded:
  sm: "8px"
  md: "12px"
  lg: "20px"
  pill: "980px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "24px"
  lg: "56px"
  xl: "88px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "12px 26px"
  button-primary-hover:
    backgroundColor: "#0077ed"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "12px 26px"
  command-chip:
    backgroundColor: "{colors.bg-alt}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "11px 16px"
  chip:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    padding: "5px 13px"
  status-pill-done:
    backgroundColor: "rgba(76, 183, 130, 0.12)"
    textColor: "{colors.status-done}"
    rounded: "6px"
    padding: "3px 9px"
  code-block:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.panel-ink}"
    rounded: "{rounded.md}"
    padding: "13px 16px"
  nav:
    height: "52px"
---

# Design System: easywork site

## Overview
**Creative North Star: "安静的指挥台"**
页面是一间安静的指挥台：Apple 式亮色壳负责呼吸感与高级感——留白承担层级、字阶承担语气、hairline 承担秩序；壳内嵌一间 Linear/Notion 式的操作间——暗色 issue 面板、状态圈、mono 元数据、白底 database 表格。管理语言不是装饰，它就是页面本体：访客在读一条真实缺陷任务的一生时，"被管理"的感觉自己长出来。

声音只有两个词：**克制**（装饰最小化，层级交给留白与字阶，动效只此一次入场）与**可信**（真实证据优先于形容词，数字来自真实任务 OYUZ-2058，合成数据一律标注）。任何让页面显得"营销"、"玩具"或"文档堆"的处理都是走错方向。

**Key Characteristics:**
- 双地面：亮壳（#ffffff / #f5f5f7 分节）+ 暗面板（#08090a 系），面板永暗、壳永亮
- mono 只用于机器事实：任务号、时间戳、命令、分支名、锚点
- 证据密度是资产：OYUZ-2058 面板的信息密度不许为"整洁"稀释
- 动效克制：一次 0.45s 入场（reduced-motion 全关），主按钮永远不参与动画

## Colors
一层 Apple 亮底、一层 Linear 暗板、一点 Notion 白卡——彩色极少，蓝色只属于动作。
### Primary
- **Action Blue** (#0071e3): 主按钮、链接、焦点环、强调词。hover 亮一档 (#0077ed)，从不作装饰底色。
- **Link on Dark** (#4da3ff, `--link`): 暗色地面上的文本链接色（对比度 ≥4.5:1）；按钮底色仍为 Action Blue。
### Secondary
- **Ops Indigo** (#5e6ad2): 品牌圆点与渐变伴色，只与 Action Blue 搭配出现。
### Semantic
- **Done Green** (#4cb782): 已合并/已流转/验证通过。暗面板内状态色，配 12% 透明底。
- **Progress Amber** (#f2994a): 修复中。
- **Danger Red** (#e5484d): 失败/breaking，页面正常态几乎不出现。
### Neutral
- **Ink** (#1d1d1f) / **Ink Muted** (#6e6e73) / **Ink Faint** (#86868b): 亮壳三级文字。
- **Paper** (#ffffff) 与 **Paper Alt** (#f5f5f7): 亮壳两节地面，分节即分层。
- **Panel** (#08090a) / **Panel Raised** (#131316) / **Panel Line** (#26272b): 暗面板三级地面。
- **Hairline** (rgba(0,0,0,0.08)): 亮壳全部 1px 分隔。
### Named Rules
**双地面规则。** 壳永远亮、面板永远暗；一块暗面板内不再出现亮色地面，亮壳内不再整块发黑——层次靠切换地面完成，不靠阴影堆叠。

## Typography
全站系统栈：SF Pro（`-apple-system` 系）+ PingFang SC 兜底中文；mono 用 SF Mono/JetBrains Mono 系。macOS/iPad 上天然贴近 Apple 本尊质感，零 webfont 依赖。
### Hierarchy
- **Display** (700, clamp(40px–68px), 1.08, −0.025em): hero 一句论点，配 `em` 强调词（实色 Action Blue，不用渐变字）。
- **Section Head** (700, 28–42px, −0.02em): 节标题，最多一句副文 (17px, Ink Muted)。
- **Title** (600, 19px): 面板内任务标题、步骤名。
- **Body** (400, 17px/1.6): 正文与副文；面板内正文降至 13px/1.65。
- **Label-Mono** (400, 10.5–13.5px): 任务号、时间戳、命令、锚点、统计数。
- **Docs Ramp**（文档页）: docs-h2 21px / docs-h3 15.5px / docs-body 14.5px/1.8 / docs-toc 13px / docs-table 12.5px / docs-chip mono 11.5px / docs-action 11px——文档密度刻意低于营销壳。

## Layout
单列居中容器 1120px，两侧 24px gutter；节与节之间 88px 垂直节奏（标题上距 > 下距）；双栏区 (面板/表格、看板/工具库) 1024px 以下堆叠；768px 以下看板单列、流程竖排。分节交替使用 Paper 与 Paper Alt。

## Elevation & Depth
Apple 分层：页面本体靠 hairline 与地面切换分层，只有"浮起物"用阴影。
**Shadow Vocabulary:**
- `0 30px 80px -20px rgba(0, 0, 0, 0.35)`: 暗色 issue 面板整体浮起，配 1px 内描边 `rgba(255,255,255,0.02)`。
- `0 1px 2px rgba(0, 0, 0, 0.04)`: 白卡（database 表、引用气泡）微影。
- 暗面板内部无阴影，只用 panel-line 1px 分隔。

## Shapes
圆角三档：面板/卡片 20px，代码块/命令条/表格容器 12px，小徽章 8px；按钮与 chips 一律 980px 全胶囊。分隔全部 1px hairline，无描边卡片（白卡用 hairline + 微影）。

## Components
- **Nav**: 52px 固定顶栏，`saturate(180%) blur(20px)` 毛玻璃 + hairline 下缘；左字标（渐变圆点 8px），中链接 14px，右语言切换 + 外链（SVG 箭头）。
- **Button Primary**: 胶囊 (#0071e3 → hover #0077ed)，16px/500；hover 变色即可，不加阴影位移。焦点环 2px Action Blue + 2px offset。
- **Command Chip**: mono 13.5px 命令条，Paper Alt 底 + hairline，右侧"复制"小按钮（有 hover 与 :focus-visible 态）。
- **Status Pill**: 11.5px 圆角 6px 状态徽章，色点 + 12% 同色底（Done Green / Panel 系灰）。
- **Chip**: 12.5px 胶囊元信息（平台名、宿主名），白底 hairline，强调词加粗。
- **Code Block**: 暗面板同材质 (12.5px mono)，注释行 Panel Muted，成功输出 Done Green。
- **Issue Panel**: 全站签名组件——Linear 式暗色工单：mono 任务号 + 状态胶囊、19px 标题、竖轴时间线（节点 11px 圆点，完成态 Done Green）、内嵌验证表 (hairline 行，修复前列 dim、结果列 mono 绿)、右栏字段对 (mut→ink)。信息密度是它的职责。
- **Database Table**: Notion 式白卡表格——14.5px 表名 + mono 计数、12px 灰表头、13px 行（域彩点 9px 圆角方块 + mono 工具名 chips + 灰描述），行间 hairline。
- **Flow Nodes**: 白卡小节点（k/mono 10.5px 灰 + v/13.5px），SVG/文本箭头连接；768px 以下竖排。

## Do's and Don'ts
### Do:
- **Do** 用 mono 承载一切机器事实：任务号、时间戳、分支、命令（`ui-monospace` 系，11–13.5px）。
- **Do** 让暗面板保持证据密度：真实表格、真实评论节选、字段栏齐全——它就是页面的可信度来源。
- **Do** 真实数字配来源标注（真实任务号/节选），合成示意数据必须就近标注"合成示意/illustrative"。
- **Do** 分节用地面切换（#ffffff ↔ #f5f5f7），节内节奏 88px。
### Don't:
- **Don't** 用渐变文字、光晕、发光边框——headline 一律实色，强调只用实色 Action Blue `em`。
- **Don't** 用 Unicode 字形当图标（▤ ↗ ✦ 等）——一律 authored inline SVG（currentColor，1.1–1.2 stroke）。
- **Don't** 给主动作加动画或让其离开首屏；入场动效只给 eyebrow/标题/副文一级，且 `prefers-reduced-motion` 全关。
- **Don't** 营销腔（空话/假数字/滚动堆料）、玩具感（游戏化/可爱插画）、文档腔（全是字没有第一眼论点）。
- **Don't** 在暗面板内用亮色地面，或在亮壳内整块发黑——层次靠双地面切换（见双地面规则）。

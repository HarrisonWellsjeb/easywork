---
name: figma-route
description: Figma 链接判型与还原路由：原型仅用于需求澄清不转代码；设计稿走确定性转码、视觉规格核对、整体效果导出。拿到 Figma 链接、要求还原 UI/核对设计稿时使用。
metadata:
  required-tools: figma_analyze, figma_to_code, figma_inspect, figma_export_image
---

# Figma 路由

拿到 Figma 链接先用 'figma_analyze' 判型：

- **原型**（所在文件夹名含'原型'）：仅用于需求澄清，不转代码；需要还原 UI 时向用户索要设计稿链接。
- **设计稿**：'figma_to_code' 转码（组件选型以返回的 IR + 项目组件库清单做语义决策，勿凭图层名手写）→ 'figma_inspect' 核对视觉数值 → 'figma_export_image' 查看整体效果。

转码产物由 agent 写入项目源码位置。

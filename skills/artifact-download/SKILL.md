---
name: artifact-download
description: 任务附件、评论附件、Figma 渲染图等产物的获取与落盘约定：换直链后由 agent curl/Write 落盘到项目约定目录。需要下载任务/评论附件或保存设计稿图片时使用。
metadata:
  required-tools: tb_download_task_files, tb_get_task_comments, tb_download_comment_files, figma_export_image
---

# 附件与文档落盘

'tb_download_task_files' / 'tb_get_task_comments' + 'tb_download_comment_files'（评论附件 fileToken 换直链）/ 'figma_export_image' 返回 URL 或 base64，由 agent 用 Bash curl / Write 落盘到项目约定目录（保留 '.yunqudev/' 惯例）。

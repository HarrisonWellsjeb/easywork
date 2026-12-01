#!/usr/bin/env node
// 输出当前仓库（git origin）对应的 GitLab project_id（一行）。纯函数在 utils/getGitlabProjectId.js。
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'

try {
  console.log(resolveGitlabProjectId())
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}

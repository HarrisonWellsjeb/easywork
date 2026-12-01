#!/usr/bin/env node
// 输出指定任务的分支元信息（workflow/<tb-id>/branch.json 全量）。
// 以 --tb-id 为锚，直接读落盘文件，不查 git 当前分支、不做分支一致性校验
// （并发/worktree 场景下当前分支不可靠，全程以 tb-id 锚定数据）。
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveWorkflowRoot } from '../utils/projectRoot'
import { taskFilePath } from '../utils/taskMeta'

const workflowRoot = resolveWorkflowRoot()

/** branch.json 的形态。 */
interface BranchMeta {
  branch: string
  targetBranch: string
  version: string
  type: 'dev' | 'fix'
  ticket: string
}

/**
 * 解析命令行参数为 { key: value }；booleans 中的 key 视为布尔开关（不带值，出现即 true）。
 * @param argv 原始 argv
 * @param booleans 视为布尔开关的 key 集合
 * @returns 解析后的标志
 */
const parseArgs = (argv: string[], booleans: string[] = []): Record<string, string | boolean> => {
  const args: Record<string, string | boolean> = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i]!.startsWith('--')) {
      const key = argv[i]!.slice(2)
      if (booleans.includes(key)) {
        args[key] = true
      } else {
        args[key] = argv[i + 1]!
        i++
      }
    }
  }
  return args
}

// 1. 必填 --tb-id <shortId>
const tbId = parseArgs(process.argv.slice(2))['tb-id'] as string | undefined
if (!tbId) {
  console.error('缺少必填参数：--tb-id <shortId>')
  console.error('用法: node getBranchMeta.js --tb-id <shortId>')
  console.error('示例: node getBranchMeta.js --tb-id LTNQ-19978')
  process.exit(1)
}

// 2. 直接读 workflow/<tb-id>/branch.json（由 createBranch 切换分支时落盘）
const branchMetaPath = taskFilePath(resolve(workflowRoot, tbId), 'branch.json')
if (!existsSync(branchMetaPath)) {
  console.error(
    `分支元信息不存在：${branchMetaPath}（请先走 /start + createBranch 落盘 branch.json）`,
  )
  process.exit(1)
}
const meta = JSON.parse(readFileSync(branchMetaPath, 'utf8')) as BranchMeta

console.log(JSON.stringify(meta))

#!/usr/bin/env node
/**
 * checkGate — review 门禁校验（只查询不拦截）。
 *
 * 核心函数 checkReviewGate 被 MCP 域工具直接 import 调用。读项目
 * `.yunqudev/reviews/` 最新报告，对当前 staged 做三重校验
 * （报告存在 / reviewedFiles 覆盖 / 无未解决 P0/P1）+ 前端项目 TDD 证据校验。
 * ok:false 是普通返回值，不抛错。git 操作固定在用户项目根执行。
 */
import { spawnSync } from 'node:child_process'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import { readLatestReview, enforceReviewGate, enforceTddGate } from '../utils/reviewGate'
import { isFrontendProject } from '../utils/isFrontendProject'

/**
 * 校验 review 门禁：读最新报告对当前 staged 做覆盖与 P0/P1 校验，前端项目额外校验 TDD。
 * @returns 完整门禁结果对象（ok/staged/isFrontend/reviewGate/tddGate/latestReport）
 */
export async function checkReviewGate(): Promise<unknown> {
  const projectRoot = resolveProjectRoot()
  const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
    encoding: 'utf8',
    cwd: projectRoot,
  })
    .stdout.trim()
    .split('\n')
    .filter(Boolean)

  const latest = readLatestReview(resolveReviewsDir())
  const reviewGate = enforceReviewGate(latest, staged)
  const isFrontend = isFrontendProject(projectRoot)
  const tddGate = enforceTddGate(latest, isFrontend)

  const ok = reviewGate.ok && tddGate.ok
  return {
    ok,
    staged,
    isFrontend,
    reviewGate,
    tddGate,
    latestReport: latest
      ? {
          verdict: latest.verdict,
          summary: latest.summary,
          reviewedFiles: latest.reviewedFiles,
          issueCount: latest.issues.length,
          createdAt: latest.createdAt,
          tdd: latest.tdd,
        }
      : null,
  }
}

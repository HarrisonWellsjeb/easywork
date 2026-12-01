#!/usr/bin/env node
// review 门禁校验（只查询不拦截）：读项目 .yunqudev/reviews/ 最新报告，对当前 staged 做三重校验
// （报告存在 / reviewedFiles 覆盖 / 无未解决 P0/P1）+ 前端项目 TDD 证据校验。commit_create 提交时做同样的强制校验。
// 用法: node checkGate.js
import { spawnSync } from 'node:child_process'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import { readLatestReview, enforceReviewGate, enforceTddGate } from '../utils/reviewGate'
import { isFrontendProject } from '../utils/isFrontendProject'

const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
  encoding: 'utf8',
  cwd: resolveProjectRoot(),
})
  .stdout.trim()
  .split('\n')
  .filter(Boolean)

const latest = readLatestReview(resolveReviewsDir())
const reviewGate = enforceReviewGate(latest, staged)
const isFrontend = isFrontendProject(resolveProjectRoot())
const tddGate = enforceTddGate(latest, isFrontend)

const ok = reviewGate.ok && tddGate.ok
console.log(
  JSON.stringify({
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
  }),
)
process.exit(ok ? 0 : 1)

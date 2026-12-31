// 整包记录推送：把 Jenkins 打包记录 JSON 注册到管理台（packages 登记簿）。
// 主路径是 agent 核对时自取登记（整包仓库匿名 LIST + config 包解 build_info，见 skills/testplan SKILL
// 「环境整包核对」）；本脚本供 Jenkins 打包后主动推送或手动补录，属可选替代。
//
// 用法：
//   E2E_UPLOAD_TOKEN=<token> npx tsx scripts/push-package.ts <record.json>
//   cat record.json | E2E_UPLOAD_TOKEN=<token> npx tsx scripts/push-package.ts -
//
// Jenkins pipeline 用法（打包后一步推送；凭证用 Credentials Binding，不要写死在 job 里）：
//   curl -sS -X POST "$E2E_CONSOLE_URL/api/e2e/packages" \
//     -H "authorization: Bearer $E2E_UPLOAD_TOKEN" -H 'content-type: application/json' \
//     --data-binary @build-record.json
//
// 环境变量：
//   E2E_CONSOLE_URL   管理台地址（默认 http://localhost:3100）
//   E2E_UPLOAD_TOKEN  上报 token（与服务端 E2E_UPLOAD_TOKEN 一致）
//
// 记录格式（name/version/buildTime 必填，其余透传，见 REPORT_SCHEMA env.package）：
//   { "name": "QueryX", "version": "5.9.5", "buildTime": "2026-12-31 09:40:10",
//     "jobUrl": "...", "packageUrl": {...}, "md5": {...} }

import { readFileSync } from 'node:fs'

const consoleUrl = (process.env.E2E_CONSOLE_URL ?? 'http://localhost:3100').replace(/\/$/, '')
const token = process.env.E2E_UPLOAD_TOKEN
if (!token) {
  console.error('缺少 E2E_UPLOAD_TOKEN')
  process.exit(1)
}

const arg = process.argv[2]
if (!arg) {
  console.error('用法：npx tsx scripts/push-package.ts <record.json | ->')
  process.exit(1)
}
const raw = arg === '-' ? readFileSync(0, 'utf8') : readFileSync(arg, 'utf8')
let body: unknown
try {
  body = JSON.parse(raw)
} catch (err) {
  console.error('记录不是合法 JSON:', err)
  process.exit(1)
}

const res = await fetch(`${consoleUrl}/api/e2e/packages`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  body: JSON.stringify(body),
})
const text = await res.text()
console.log(res.status, text)
process.exit(res.ok ? 0 : 1)

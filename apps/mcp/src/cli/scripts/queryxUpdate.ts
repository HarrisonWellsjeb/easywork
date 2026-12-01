#!/usr/bin/env node
// queryx 更新：ssh root@<ip>，进入 /opt/queryx/scripts 跑 bash queryx.sh rebuild。
// 假定 SSH 密钥免密登录；过程信息走 stderr，纯 JSON 结果走 stdout。
import { spawnSync } from 'node:child_process'

const ip = process.argv[2]
if (!ip) {
  console.error('[queryx] 缺少参数：用法 queryxUpdate.js <ip>')
  console.log(JSON.stringify({ ok: false, error: '缺少 ip 参数' }))
  process.exit(1)
}

const remote = `"cd /opt/queryx/scripts && bash queryx.sh rebuild"`
console.error(`[queryx] ssh root@${ip} 执行 rebuild …`)

const r = spawnSync(
  'ssh',
  ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=10', `root@${ip}`, remote],
  {
    encoding: 'utf8',
  },
)

const result = {
  ok: r.status === 0,
  code: r.status ?? 1,
  stdout: (r.stdout ?? '').trim(),
  stderr: (r.stderr ?? '').trim(),
}

if (r.status !== 0) {
  console.error(`[queryx] 失败 (exit ${r.status})`)
}
console.log(JSON.stringify(result))

if (r.status !== 0) process.exit(1)

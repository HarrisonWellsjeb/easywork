#!/usr/bin/env node
// queryx 更新：ssh root@<ip>，进入 /opt/queryx/scripts 跑 bash queryx.sh rebuild。
// 假定 SSH 密钥免密登录；过程信息走 stderr。
import { spawnSync } from 'node:child_process'

/**
 * 核心入口：通过 ssh 在远端执行 queryx rebuild。
 * @param ip 远端主机 IP（SSH 密钥免密登录）
 * @returns 执行结果（ok 为 false 表示远端命令非零退出或 spawn 失败）
 */
export async function rebuildQueryx(
  ip: string,
): Promise<{ ok: boolean; code: number; stdout: string; stderr: string }> {
  if (!ip) throw new Error('缺少参数：必须传入远端主机 ip')

  const remote = `"cd /opt/queryx/scripts && bash queryx.sh rebuild"`
  console.error(`[queryx] ssh root@${ip} 执行 rebuild …`)

  const r = spawnSync(
    'ssh',
    ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=10', `root@${ip}`, remote],
    {
      encoding: 'utf8',
    },
  )

  if (r.error) {
    console.error(`[queryx] ssh 启动失败：${r.error.message}`)
    return { ok: false, code: 1, stdout: '', stderr: r.error.message }
  }

  const result = {
    ok: r.status === 0,
    code: r.status ?? 1,
    stdout: (r.stdout ?? '').trim(),
    stderr: (r.stderr ?? '').trim(),
  }

  if (!result.ok) {
    console.error(`[queryx] 失败 (exit ${result.code})`)
  }
  return result
}

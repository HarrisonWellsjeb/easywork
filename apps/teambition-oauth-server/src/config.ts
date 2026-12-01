export interface ServerConfig {
  appId: string
  appSecret: string
  apiBase: string
  port: number
  gitlab: {
    appId: string
    appSecret: string
    apiBase: string
  }
  figma: {
    appId: string
    appSecret: string
  }
  dingtalk: {
    appKey: string
    appSecret: string
  }
}

/**
 * 从环境变量读取服务配置。
 * 必填：TB_APP_ID、TB_APP_SECRET；可选：TB_API_BASE（默认 open.teambition.com）、PORT（默认 3001）。
 * 可选：GITLAB_APP_ID、GITLAB_APP_SECRET、GITLAB_API_BASE（GitLab 实例地址，值见内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》）。
 */
export function loadConfig(): ServerConfig {
  const appId = process.env.TB_APP_ID
  const appSecret = process.env.TB_APP_SECRET
  if (!appId || !appSecret) {
    throw new Error('缺少必填环境变量：TB_APP_ID 和 TB_APP_SECRET')
  }
  return {
    appId,
    appSecret,
    apiBase: process.env.TB_API_BASE || 'https://open.teambition.com/api',
    port: Number(process.env.PORT) || 3001,
    gitlab: {
      appId: process.env.GITLAB_APP_ID || '',
      appSecret: process.env.GITLAB_APP_SECRET || '',
      apiBase: process.env.GITLAB_API_BASE || '',
    },
    figma: {
      appId: process.env.FIGMA_APP_ID || '',
      appSecret: process.env.FIGMA_APP_SECRET || '',
    },
    dingtalk: {
      appKey: process.env.DINGTALK_APP_KEY || '',
      appSecret: process.env.DINGTALK_APP_SECRET || '',
    },
  }
}

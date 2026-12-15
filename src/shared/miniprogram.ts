const EMBED_STORAGE_KEY = 'siot.embed.miniprogram'

interface WxMiniProgramApi {
  navigateBack?: (options?: { delta?: number }) => void
  reLaunch?: (options: { url: string }) => void
  switchTab?: (options: { url: string }) => void
  postMessage?: (options: { data: unknown }) => void
}

interface MiniProgramHandoffBridge {
  /** 小程序运行期向内嵌 H5 注入/更新最新令牌（不刷新页面、不丢当前浏览状态） */
  setToken: (token: string, expiresAt?: string) => void
}

declare global {
  interface Window {
    __wxjs_environment?: string
    __SIOT_HANDOFF__?: MiniProgramHandoffBridge
    wx?: {
      miniProgram?: WxMiniProgramApi
    }
  }
}

/** 记录当前 WebView 会话来自小程序内嵌入口（生命周期仅限当前 WebView 会话） */
export function markMiniProgramEmbed() {
  try {
    window.sessionStorage.setItem(EMBED_STORAGE_KEY, '1')
  } catch {
    // 受限存储环境忽略
  }
}

export function clearMiniProgramEmbed() {
  try {
    window.sessionStorage.removeItem(EMBED_STORAGE_KEY)
  } catch {
    // 受限存储环境忽略
  }
}

/** 是否运行在真实的微信小程序 web-view 容器环境中 */
export function isMiniProgramRuntime(): boolean {
  if (typeof window === 'undefined') return false
  if (window.__wxjs_environment === 'miniprogram') return true
  return typeof navigator !== 'undefined' && /miniProgram/i.test(navigator.userAgent)
}

/** 是否运行在微信小程序 web-view 内嵌模式 */
export function isMiniProgram(): boolean {
  if (isMiniProgramRuntime()) return true
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(EMBED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** 返回小程序上一页 */
export function backToMiniProgram(): boolean {
  const api = typeof window !== 'undefined' ? window.wx?.miniProgram : undefined
  if (typeof api?.navigateBack === 'function') {
    api.navigateBack({ delta: 1 })
    return true
  }
  return false
}

/** 通知小程序清理失效会话并重回小程序原生登录页 */
export function relaunchMiniProgramLogin(reason: 'expired' | 'unauthorized' = 'expired'): boolean {
  const api = typeof window !== 'undefined' ? window.wx?.miniProgram : undefined
  if (typeof api?.reLaunch === 'function') {
    api.reLaunch({ url: `/pages/login/index?reason=${reason}` })
    return true
  }
  return false
}

/**
 * 安装小程序运行期令牌注入入口（仅在小程序内嵌模式启用）：
 * 1. `window.__SIOT_HANDOFF__.setToken(token, expiresAt)`
 * 2. `window.postMessage({ type: 'SIOT_SET_TOKEN', token, expiresAt }, ...)`
 */
export function installMiniProgramTokenBridge(onToken: (token: string, expiresAt: string) => void): () => void {
  if (typeof window === 'undefined' || !isMiniProgram()) return () => {}
  const apply = (token: unknown, expiresAt?: unknown) => {
    if (typeof token !== 'string' || !token.trim()) return
    onToken(token.trim(), typeof expiresAt === 'string' ? expiresAt : '')
  }
  window.__SIOT_HANDOFF__ = { setToken: apply }
  const onMessage = (e: MessageEvent) => {
    const data = e.data
    if (data && typeof data === 'object' && (data as { type?: unknown }).type === 'SIOT_SET_TOKEN') {
      apply((data as { token?: unknown }).token, (data as { expiresAt?: unknown }).expiresAt)
    }
  }
  window.addEventListener('message', onMessage)
  return () => {
    window.removeEventListener('message', onMessage)
    delete window.__SIOT_HANDOFF__
  }
}

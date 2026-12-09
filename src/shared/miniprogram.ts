const EMBED_STORAGE_KEY = 'siot.embed.miniprogram'

interface WxMiniProgramApi {
  navigateBack?: (options?: { delta?: number }) => void
  reLaunch?: (options: { url: string }) => void
  switchTab?: (options: { url: string }) => void
  postMessage?: (options: { data: unknown }) => void
}

declare global {
  interface Window {
    __wxjs_environment?: string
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

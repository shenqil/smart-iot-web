import { useEffect } from 'react'
import { refreshToken } from '@/api/auth'
import { installMiniProgramTokenBridge, isMiniProgram } from '@/shared/miniprogram'
import { effectiveIssuedAt, SESSION_STORAGE_KEY, useSession } from '@/stores/session'
import { currentPath, entryPath, loginPath, navigateTo } from './navigation'
import { queryClient } from './queryClient'

/** 每满 24h 主动换发新 7 天令牌（服务端保留旧令牌 30 秒交接宽限期） */
export const ROTATE_INTERVAL_MS = 24 * 60 * 60 * 1000
/** 换发遇到瞬时网络错误后的重试间隔 */
const RETRY_DELAY_MS = 60 * 1000
/** 多标签页并发换发短锁（10 秒） */
const REFRESH_LOCK_KEY = 'siot.refresh.lock'
const REFRESH_LOCK_TTL_MS = 10_000

function acquireRefreshLock(now = Date.now()): boolean {
  try {
    const raw = Number(localStorage.getItem(REFRESH_LOCK_KEY))
    if (Number.isFinite(raw) && raw > now) return false
    localStorage.setItem(REFRESH_LOCK_KEY, String(now + REFRESH_LOCK_TTL_MS))
    return true
  } catch {
    return true
  }
}

function releaseRefreshLock() {
  try {
    localStorage.removeItem(REFRESH_LOCK_KEY)
  } catch {
    // 隐私模式忽略
  }
}

/**
 * 多标签页登录态同步 + 7 天令牌满 24h 自动轮换 + 小程序令牌注入入口
 * - 独立 Web / H5：启动时判断是否已满 24h，满则立即换发，未满则按精准剩余时间定时换发
 * - 小程序内嵌 H5：不主动刷新令牌，仅接收小程序注入的新令牌
 */
export function SessionWatcher() {
  useEffect(() => {
    const onStorage = async (e: StorageEvent) => {
      if (e.key !== SESSION_STORAGE_KEY) return
      const { token: before, sessionId: beforeSid } = useSession.getState()
      await useSession.persist.rehydrate()
      const { token: after, sessionId: afterSid } = useSession.getState()
      if (before === after) return
      if (!after) {
        queryClient.clear()
        if (!['/login', '/h5/login'].includes(window.location.pathname))
          navigateTo(loginPath(currentPath()), { replace: true })
      } else if (!before || beforeSid !== afterSid) {
        queryClient.clear()
        navigateTo(entryPath(), { replace: true }) // 其他标签页登录或切换了账号
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // 小程序内嵌时：注册运行期令牌注入入口，并跳过自动续期
  useEffect(() => {
    if (isMiniProgram()) {
      return installMiniProgramTokenBridge((token, expiresAt) => {
        useSession.getState().updateToken(token, expiresAt)
      })
    }

    let timer: number | null = null
    let refreshing = false
    let disposed = false

    const clearTimer = () => {
      if (timer != null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const scheduleNext = () => {
      clearTimer()
      if (disposed || refreshing) return
      const { token, expiresAt, issuedAt } = useSession.getState()
      if (!token) return
      const now = Date.now()
      // 已明确过期的令牌不再轮询，交由业务请求 401 统一跳转登录
      if (expiresAt) {
        const exp = Date.parse(expiresAt)
        if (Number.isFinite(exp) && exp <= now) return
      }
      const base = effectiveIssuedAt(issuedAt, expiresAt)
      const remain = base != null ? base + ROTATE_INTERVAL_MS - now : 0
      if (remain <= 0) {
        void runRefresh()
      } else {
        timer = window.setTimeout(() => {
          void runRefresh()
        }, remain)
      }
    }

    const runRefresh = async () => {
      if (disposed || refreshing) return
      const { token } = useSession.getState()
      if (!token) return
      if (!acquireRefreshLock()) {
        // 其他标签页正在换发，稍后重新检查同步结果
        clearTimer()
        timer = window.setTimeout(scheduleNext, REFRESH_LOCK_TTL_MS)
        return
      }
      refreshing = true
      clearTimer()
      try {
        await refreshToken()
      } catch {
        // 网络抖动等瞬时失败：1 分钟后重试；若为 401 已过期由全局拦截器处理
        if (!disposed && useSession.getState().token) {
          timer = window.setTimeout(scheduleNext, RETRY_DELAY_MS)
        }
        return
      } finally {
        refreshing = false
        releaseRefreshLock()
      }
      scheduleNext()
    }

    scheduleNext()

    const unsubscribe = useSession.subscribe((state, prev) => {
      if (state.token !== prev.token || state.issuedAt !== prev.issuedAt || state.expiresAt !== prev.expiresAt) {
        scheduleNext()
      }
    })

    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleNext()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      disposed = true
      clearTimer()
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return null
}

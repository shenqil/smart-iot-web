import { useEffect } from 'react'
import { refreshToken } from '@/api/auth'
import { SESSION_STORAGE_KEY, useSession } from '@/stores/session'
import { currentPath, entryPath, loginPath, navigateTo } from './navigation'
import { queryClient } from './queryClient'

/** 距离过期不足 24h 时自动静默续期（后端 7 天令牌） */
const REFRESH_THRESHOLD_MS = 24 * 60 * 60 * 1000
const REFRESH_CHECK_MS = 30 * 60 * 1000

/** 多标签页登录态同步 + 7 天令牌临期自动续期 */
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

  useEffect(() => {
    let refreshing = false
    const tryRefresh = () => {
      if (refreshing) return
      const { token, expiresAt } = useSession.getState()
      if (!token || !expiresAt) return
      const exp = Date.parse(expiresAt)
      if (!Number.isFinite(exp)) return
      const remain = exp - Date.now()
      if (remain > 0 && remain < REFRESH_THRESHOLD_MS) {
        refreshing = true
        refreshToken()
          .catch(() => {
            // 静默忽略，真正失效时由业务请求 401 统一处理
          })
          .finally(() => {
            refreshing = false
          })
      }
    }
    tryRefresh()
    const timer = window.setInterval(tryRefresh, REFRESH_CHECK_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tryRefresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return null
}

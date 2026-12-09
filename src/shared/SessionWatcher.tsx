import { useEffect } from 'react'
import { SESSION_STORAGE_KEY, useSession } from '@/stores/session'
import { currentPath, entryPath, loginPath, navigateTo } from './navigation'
import { queryClient } from './queryClient'

/** 多标签页登录态同步（令牌不过期，无需本地倒计时踢出） */
export function SessionWatcher() {
  useEffect(() => {
    const onStorage = async (e: StorageEvent) => {
      if (e.key !== SESSION_STORAGE_KEY) return
      const before = useSession.getState().token
      await useSession.persist.rehydrate()
      const after = useSession.getState().token
      if (before === after) return
      queryClient.clear()
      if (!after) {
        if (!['/login', '/h5/login'].includes(window.location.pathname))
          navigateTo(loginPath(currentPath()), { replace: true })
      } else {
        navigateTo(entryPath(), { replace: true }) // 其他标签页切换了账号
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return null
}

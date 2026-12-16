import { useLayoutEffect } from 'react'

let lockCount = 0
let lockedRoute = ''

const currentRoute = () => `${window.location.pathname}${window.location.search}`

function lock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  if (lockCount === 0) {
    lockedRoute = currentRoute()
    // 只锁根滚动容器，避免固定 body 使 window.scrollY 归零。
    document.documentElement.classList.add('h5-scroll-locked')
  }
  lockCount += 1
}

function unlock() {
  if (typeof document === 'undefined' || typeof window === 'undefined' || lockCount === 0) return
  lockCount -= 1
  if (lockCount === 0) {
    document.documentElement.classList.remove('h5-scroll-locked')
    if (currentRoute() !== lockedRoute) window.scrollTo(0, 0)
  }
}

/** 弹窗打开时锁定底层页面滚动（支持多层弹窗引用计数；若关闭伴随路由变更则回到顶部） */
export function useBodyScrollLock(locked: boolean) {
  useLayoutEffect(() => {
    if (!locked) return
    lock()
    return () => unlock()
  }, [locked])
}

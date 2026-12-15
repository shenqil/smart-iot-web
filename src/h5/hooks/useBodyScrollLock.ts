import { useLayoutEffect } from 'react'

let lockCount = 0
let savedScrollY = 0
let lockedRoute = ''
let prevBodyStyle = { position: '', top: '', left: '', right: '', width: '' }

const currentRoute = () => `${window.location.pathname}${window.location.search}`

function lock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  if (lockCount === 0) {
    savedScrollY = window.scrollY || document.documentElement.scrollTop || 0
    lockedRoute = currentRoute()
    const { style } = document.body
    prevBodyStyle = {
      position: style.position,
      top: style.top,
      left: style.left,
      right: style.right,
      width: style.width,
    }
    document.documentElement.classList.add('h5-scroll-locked')
    document.body.classList.add('h5-scroll-locked')
    style.position = 'fixed'
    style.top = `-${savedScrollY}px`
    style.left = '0'
    style.right = '0'
    style.width = '100%'
  }
  lockCount += 1
}

function unlock() {
  if (typeof document === 'undefined' || typeof window === 'undefined' || lockCount === 0) return
  lockCount -= 1
  if (lockCount === 0) {
    document.documentElement.classList.remove('h5-scroll-locked')
    document.body.classList.remove('h5-scroll-locked')
    const { style } = document.body
    style.position = prevBodyStyle.position
    style.top = prevBodyStyle.top
    style.left = prevBodyStyle.left
    style.right = prevBodyStyle.right
    style.width = prevBodyStyle.width
    const routeChanged = currentRoute() !== lockedRoute
    window.scrollTo(0, routeChanged ? 0 : savedScrollY)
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

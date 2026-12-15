import { type ReactNode, useRef, useState } from 'react'
import { Icon } from './Icon'

const THRESHOLD = 56
const MAX_PULL = 84

/**
 * 文档流友好的轻量下拉刷新：
 * 仅在 window.scrollY <= 0 且向下拉时触发，不阻塞正常滚动，不阻碍浏览器地址栏收缩。
 */
export function PullRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef<number | null>(null)

  const onTouchStart = (e: React.TouchEvent) => {
    if (refreshing) return
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0
    if (scrollY <= 1 && e.touches.length === 1) {
      startY.current = e.touches[0].clientY
    } else {
      startY.current = null
    }
  }

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || refreshing) return
    const dy = e.touches[0].clientY - startY.current
    if (dy <= 0) {
      setPull(0)
      return
    }
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0
    if (scrollY > 1) {
      startY.current = null
      setPull(0)
      return
    }
    setPull(Math.min(MAX_PULL, dy * 0.45))
  }

  const onTouchEnd = () => {
    if (startY.current === null) return
    startY.current = null
    if (pull >= THRESHOLD && !refreshing) {
      setRefreshing(true)
      setPull(44)
      void Promise.resolve(onRefresh()).finally(() => {
        setRefreshing(false)
        setPull(0)
      })
    } else {
      setPull(0)
    }
  }

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
      {(pull > 0 || refreshing) && (
        <div className="lg-ptr-indicator" style={{ height: pull }} aria-live="polite">
          <Icon name="refresh" size={16} className={refreshing ? 'lg-spin' : undefined} />
          <span>{refreshing ? '正在刷新…' : pull >= THRESHOLD ? '松开刷新' : '下拉刷新'}</span>
        </div>
      )}
      {children}
    </div>
  )
}

import { NavBar, Tabs } from 'antd-mobile'
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { backToMiniProgram, isMiniProgram } from '@/shared/miniprogram'
import { Icon } from './Icon'

const positions = new Map<string, number>()
const remember = (key: string, value: number) => {
  positions.delete(key)
  positions.set(key, value)
  if (positions.size > 80) positions.delete(positions.keys().next().value ?? '')
}
export function Page({
  title,
  children,
  tabs,
  tab,
  onTab,
  back = true,
  right,
  onScroll,
  titleClick,
  tabBar = 'top',
  header = true,
  tools,
}: {
  title: ReactNode
  children: ReactNode
  tabs?: { key: string; title: string; icon?: string }[]
  tab?: string
  onTab?: (v: string) => void
  back?: boolean
  right?: ReactNode
  onScroll?: (el: HTMLElement) => void
  titleClick?: () => void
  /** 设备工作区页签固定在底部；告警等列表页签留在顶栏。 */
  tabBar?: 'top' | 'bottom'
  header?: boolean
  /** 跟吸顶页头放在一起 */
  tools?: ReactNode
}) {
  const navigate = useNavigate(),
    location = useLocation(),
    cid = useCompanyId(),
    me = useMe(),
    embedded = isMiniProgram()

  useEffect(() => {
    if (embedded && typeof title === 'string' && title) {
      document.title = title
    }
  }, [embedded, title])
  const ref = useRef<HTMLElement>(null),
    content = useRef<HTMLDivElement>(null),
    headerRef = useRef<HTMLElement>(null),
    key = `${me.id}:${cid}:${location.pathname}${location.search}`
  useLayoutEffect(() => {
    const el = ref.current,
      body = content.current
    if (!el || !body) return
    let pending = true,
      userInteracted = false,
      last = positions.get(key) ?? 0,
      lastCollapse = -1,
      rafId = 0

    const obscured = () => {
      const tab = el.closest('.h5-tab-container')
      return tab instanceof HTMLElement && getComputedStyle(tab).display === 'none'
    }
    const getScrollY = () =>
      Math.max(
        typeof window !== 'undefined' ? window.scrollY || document.documentElement.scrollTop || 0 : 0,
        el.scrollTop || 0,
      )

    const collapse = () => {
      const val = Math.min(1, Math.max(0, getScrollY() / 120))
      if (Math.abs(val - lastCollapse) < 0.005) return
      lastCollapse = val
      el.style.setProperty('--collapse', String(val))
    }

    const restore = () => {
      if (obscured() || !pending || userInteracted) return
      const maxScroll = Math.max(
        typeof document !== 'undefined' ? document.documentElement.scrollHeight - window.innerHeight : 0,
        el.scrollHeight - el.clientHeight,
      )
      if (typeof window !== 'undefined') window.scrollTo(0, last)
      el.scrollTop = last
      collapse()
      if (maxScroll >= last) pending = false
    }

    const record = () => {
      if (obscured()) return
      if (!pending) last = getScrollY()
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        collapse()
        onScroll?.(el)
      })
    }

    const takeOver = () => {
      if (obscured()) return
      userInteracted = true
      pending = false
      last = getScrollY()
    }

    const syncChrome = () => {
      const page = el.closest('.h5-page')
      const height = headerRef.current?.offsetHeight ?? 0
      if (page instanceof HTMLElement && height > 0) page.style.setProperty('--h5-chrome-offset', `${height}px`)
    }
    restore()
    syncChrome()
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            syncChrome()
            restore()
          })
    observer?.observe(body)
    if (headerRef.current) observer?.observe(headerRef.current)

    const onViewport = () => syncChrome()
    window.visualViewport?.addEventListener('resize', onViewport)
    window.addEventListener('scroll', record, { passive: true })
    el.addEventListener('scroll', record)
    window.addEventListener('wheel', takeOver, { passive: true })
    window.addEventListener('touchstart', takeOver, { passive: true })
    window.addEventListener('touchmove', takeOver, { passive: true })
    window.addEventListener('pointerdown', takeOver, { passive: true })
    window.addEventListener('keydown', takeOver)
    el.addEventListener('wheel', takeOver, { passive: true })
    el.addEventListener('touchstart', takeOver, { passive: true })
    el.addEventListener('touchmove', takeOver, { passive: true })
    el.addEventListener('pointerdown', takeOver, { passive: true })
    el.addEventListener('keydown', takeOver)

    return () => {
      remember(key, last)
      if (rafId) cancelAnimationFrame(rafId)
      observer?.disconnect()
      window.visualViewport?.removeEventListener('resize', onViewport)
      window.removeEventListener('scroll', record)
      el.removeEventListener('scroll', record)
      window.removeEventListener('wheel', takeOver)
      window.removeEventListener('touchstart', takeOver)
      window.removeEventListener('touchmove', takeOver)
      window.removeEventListener('pointerdown', takeOver)
      window.removeEventListener('keydown', takeOver)
      el.removeEventListener('wheel', takeOver)
      el.removeEventListener('touchstart', takeOver)
      el.removeEventListener('touchmove', takeOver)
      el.removeEventListener('pointerdown', takeOver)
      el.removeEventListener('keydown', takeOver)
    }
  }, [key, onScroll])
  const bottomTabs = tabBar === 'bottom' && !!tabs?.length
  const hasTopTabs = !!tabs?.length && tabBar === 'top'
  const hasHistory = typeof window !== 'undefined' && (window.history.state?.idx ?? 0) > 0
  const showBack = back && (!embedded || hasHistory)
  const showNavBar = header && (!embedded || showBack || Boolean(titleClick || right))
  const showChrome = showNavBar || (header && (hasTopTabs || Boolean(tools)))

  const handleBack = () => {
    if (hasHistory) {
      navigate(-1)
      return
    }
    if (embedded && backToMiniProgram()) return
    navigate(`/h5/${cid}/home`)
  }

  return (
    <div className={`h5-page${showChrome ? '' : ' h5-page-bare'}${bottomTabs ? ' has-bottom-tabs' : ''}`}>
      {showChrome && (
        <header className="h5-chrome" ref={headerRef}>
          {showNavBar && (
            <NavBar back={showBack ? undefined : null} onBack={handleBack} right={right}>
              {titleClick ? (
                <button type="button" className="h5-title h5-title-switch" onClick={titleClick}>
                  {title}
                  <Icon name="caret" size={14} />
                </button>
              ) : (
                <span className="h5-title">{title}</span>
              )}
            </NavBar>
          )}
          {hasTopTabs && (
            <Tabs activeKey={tab} onChange={onTab}>
              {tabs.map((t) => (
                <Tabs.Tab
                  key={t.key}
                  title={
                    t.icon ? (
                      <span className="h5-tab-label">
                        <Icon name={t.icon} size={16} />
                        {t.title}
                      </span>
                    ) : (
                      t.title
                    )
                  }
                />
              ))}
            </Tabs>
          )}
          {tools}
        </header>
      )}
      <main
        className="h5-scroll"
        ref={ref}
        aria-label={typeof title === 'string' ? title : '页面内容'}
        onScroll={(e) => onScroll?.(e.currentTarget)}
      >
        <div className="h5-content" ref={content}>
          {children}
        </div>
      </main>
      {bottomTabs && (
        <nav className="h5-workspace-bar" aria-label="设备页面">
          {tabs?.map((item) => (
            <button
              key={item.key}
              type="button"
              className={item.key === tab ? 'is-current' : undefined}
              aria-current={item.key === tab ? 'page' : undefined}
              onClick={() => onTab?.(item.key)}
            >
              {item.icon ? <Icon name={item.icon} size={20} /> : null}
              {item.title}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

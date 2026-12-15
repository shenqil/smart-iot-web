import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  pageTitle,
  children,
  tabs,
  tab,
  onTab,
  back = true,
  right,
  titleClick,
  tabBar = 'top',
  header = true,
  tools,
  className,
  scrollResetToken,
}: {
  title: ReactNode
  /** 标题为自定义节点时，用于小程序同步原生导航栏标题与无障碍标签。 */
  pageTitle?: string
  children: ReactNode
  tabs?: { key: string; title: string; icon?: string }[]
  tab?: string
  onTab?: (v: string) => void
  back?: boolean
  right?: ReactNode
  titleClick?: () => void
  /** 设备工作区页签固定在底部胶囊；列表页签留在顶部。 */
  tabBar?: 'top' | 'bottom'
  header?: boolean
  /** 跟吸顶页头放在一起 */
  tools?: ReactNode
  className?: string
  /** 递增时清除当前路由的滚动记忆并回到顶部 */
  scrollResetToken?: number
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const cid = useCompanyId()
  const me = useMe()
  const embedded = isMiniProgram()
  const documentTitle = pageTitle ?? (typeof title === 'string' ? title : '')
  const [scrolled, setScrolled] = useState(false)
  const pageRef = useRef<HTMLDivElement>(null)
  const prevResetToken = useRef(scrollResetToken)
  const key = `${me.id}:${cid}:${location.pathname}${location.search}`

  useEffect(() => {
    if (embedded && documentTitle) {
      document.title = documentTitle
    }
  }, [embedded, documentTitle])

  const bottomTabs = tabBar === 'bottom' && !!tabs?.length
  const hasTopTabs = !!tabs?.length && tabBar === 'top'
  const hasHistory = typeof window !== 'undefined' && (window.history.state?.idx ?? 0) > 0
  const showBack = back && !embedded
  const showNavBar = header && !embedded

  // 文档级滚动监听与位置记忆（不锁容器，保证手机浏览器地址栏正常收缩）
  useLayoutEffect(() => {
    const el = pageRef.current
    if (!el) return
    const reset = scrollResetToken !== undefined && scrollResetToken !== prevResetToken.current
    prevResetToken.current = scrollResetToken
    if (reset) positions.delete(key)

    let last = reset ? 0 : (positions.get(key) ?? 0)
    const obscured = () => {
      const tabBox = el.closest('.h5-tab-container')
      return tabBox instanceof HTMLElement && getComputedStyle(tabBox).display === 'none'
    }

    if (!obscured() && reset) {
      window.scrollTo(0, 0)
    }

    const onScroll = () => {
      if (obscured()) return
      const y = window.scrollY || document.documentElement.scrollTop || 0
      last = y
      setScrolled(y > 16)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      remember(key, last)
      window.removeEventListener('scroll', onScroll)
    }
  }, [key, scrollResetToken])

  const handleBack = () => {
    if (hasHistory) {
      navigate(-1)
      return
    }
    if (embedded && backToMiniProgram()) return
    navigate(`/h5/${cid}/home`)
  }

  return (
    <div ref={pageRef} className={`h5-page${bottomTabs ? ' has-bottom-tabs' : ''}${className ? ` ${className}` : ''}`}>
      {showNavBar && (
        <header className={`lg-topbar lg-glass-strong${scrolled ? ' is-scrolled' : ''}`}>
          {showBack ? (
            <button type="button" className="lg-icon-btn" onClick={handleBack} aria-label="返回">
              <Icon name="chevL" size={20} />
            </button>
          ) : (
            <span className="lg-topbar-spacer" />
          )}
          <div className="lg-topbar-title lg-ellipsis">
            {titleClick ? (
              <button type="button" className="lg-topbar-switch" onClick={titleClick}>
                <span className="lg-ellipsis">{title}</span>
                <Icon name="caret" size={14} />
              </button>
            ) : (
              title
            )}
          </div>
          {right ?? <span className="lg-topbar-spacer" />}
        </header>
      )}

      {hasTopTabs && (
        <div className="lg-segmented lg-glass-strong" role="tablist">
          {tabs.map((t) => {
            const active = t.key === tab
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? 'active' : undefined}
                onClick={() => onTab?.(t.key)}
              >
                {t.icon && <Icon name={t.icon} size={15} />}
                {t.title}
              </button>
            )
          })}
        </div>
      )}

      {tools}

      <main aria-label={documentTitle || '页面内容'}>{children}</main>

      {bottomTabs && (
        <nav className="lg-tabbar lg-glass-strong" aria-label="设备页面">
          {tabs?.map((item) => {
            const active = item.key === tab
            return (
              <button
                key={item.key}
                type="button"
                className={`lg-tabbar-item${active ? ' active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onTab?.(item.key)}
              >
                {item.icon && <Icon name={item.icon} size={21} />}
                <span>{item.title}</span>
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}

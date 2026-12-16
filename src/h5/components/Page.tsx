import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { backToMiniProgram, isMiniProgram } from '@/shared/miniprogram'
import { Icon } from './Icon'
import { type PageSearchConfig, PageTopBar } from './PageTopBar'
import { SearchFilterBar } from './selection'

export type { PageSearchConfig } from './PageTopBar'

export function Page({
  title,
  pageTitle,
  children,
  tabs,
  tab,
  onTab,
  back = true,
  tabBar = 'top',
  header = true,
  scrolledAction,
  search,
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
  /** 设备工作区页签固定在底部胶囊；列表页签留在顶部。 */
  tabBar?: 'top' | 'bottom'
  header?: boolean
  /** 向上滚动后在顶部栏右侧展示的快捷图标按钮 */
  scrolledAction?: ReactNode
  /** 二级页顶部栏下方搜索配置；向上滚动消失后单行融入顶部栏。 */
  search?: PageSearchConfig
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
  const [merged, setMerged] = useState(false)
  const pageRef = useRef<HTMLDivElement>(null)
  const topbarRef = useRef<HTMLElement>(null)
  const searchSlotRef = useRef<HTMLDivElement>(null)
  const searchFocusedRef = useRef(false)
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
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
  const canMergeSearch = showNavBar && !!search

  const evaluateMerge = useCallback(() => {
    if (!canMergeSearch) {
      setMerged(false)
      return
    }
    if (searchFocusedRef.current) return
    const topEl = topbarRef.current
    const slotEl = searchSlotRef.current
    if (!topEl || !slotEl) return
    const topRect = topEl.getBoundingClientRect()
    const slotRect = slotEl.getBoundingClientRect()
    if (topRect.height === 0 && slotRect.height === 0) return
    setMerged((prev) => {
      if (prev) return slotRect.top < topRect.bottom - 4
      return slotRect.bottom <= topRect.bottom + 10
    })
  }, [canMergeSearch])

  const handleSearchFocusChange = useCallback(
    (focused: boolean) => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current)
        blurTimerRef.current = null
      }
      searchFocusedRef.current = focused
      if (!focused) {
        // 延迟重新判定融合态，避免 blur 先于 click 卸载相邻按钮导致点击被吞
        blurTimerRef.current = setTimeout(() => {
          blurTimerRef.current = null
          evaluateMerge()
        }, 120)
      }
    },
    [evaluateMerge],
  )

  useEffect(
    () => () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
    },
    [],
  )

  // 文档级滚动监听：每次路由或重置变更都回到顶部，不记住之前滚动位置
  useLayoutEffect(() => {
    const el = pageRef.current
    if (!el) return
    const reset = scrollResetToken !== undefined && scrollResetToken !== prevResetToken.current
    prevResetToken.current = scrollResetToken

    const obscured = () => {
      const tabBox = el.closest('.h5-tab-container')
      return tabBox instanceof HTMLElement && getComputedStyle(tabBox).display === 'none'
    }

    if (!obscured() && (reset || key)) {
      window.scrollTo(0, 0)
    }

    const onScroll = () => {
      if (obscured()) return
      const y = window.scrollY || document.documentElement.scrollTop || 0
      setScrolled(y > 16)
      evaluateMerge()
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
    }
  }, [key, scrollResetToken, evaluateMerge])

  const handleBack = () => {
    if (hasHistory) {
      navigate(-1)
      return
    }
    if (embedded && backToMiniProgram()) return
    navigate(`/h5/${cid}/home`)
  }

  const isMerged = canMergeSearch && merged

  return (
    <div
      ref={pageRef}
      className={`h5-page h5-page-shell${showNavBar ? ' has-topbar' : ''}${bottomTabs ? ' has-bottom-tabs' : ''}${className ? ` ${className}` : ''}`}
    >
      {showNavBar && (
        <PageTopBar
          ref={topbarRef}
          title={title}
          showBack={showBack}
          onBack={handleBack}
          scrolled={scrolled}
          scrolledAction={scrolledAction}
          merged={isMerged}
          search={search}
          onSearchFocusChange={handleSearchFocusChange}
        />
      )}

      <div className="h5-page-body">
        {search &&
          (showNavBar ? (
            <div
              ref={searchSlotRef}
              className={`lg-page-search-slot${isMerged ? ' is-merged' : ''}`}
              aria-hidden={isMerged || undefined}
              inert={isMerged}
            >
              <SearchFilterBar
                {...search}
                sticky={false}
                onFocus={() => handleSearchFocusChange(true)}
                onBlur={() => handleSearchFocusChange(false)}
              />
            </div>
          ) : (
            <SearchFilterBar {...search} sticky />
          ))}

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
      </div>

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

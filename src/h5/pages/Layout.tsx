import { formatCensusCount, unprocessedAlarmCountQuery } from '@shared/api/alarm'
import { resetCompanyCache } from '@shared/queryClient'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useOutlet } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { isMiniProgram } from '@/shared/miniprogram'
import { Icon, OfflineBanner } from '../ui'
import '../styles/h5.css'
import { rememberTabScroll, tabScrollTarget } from './tabScroll'

const ROOT_TABS = ['home', 'devices', 'alarms', 'me'] as const
type RootTab = (typeof ROOT_TABS)[number]

const TAB_ITEMS: { key: RootTab; title: string; icon: string }[] = [
  { key: 'home', title: '首页', icon: 'home' },
  { key: 'devices', title: '设备', icon: 'devices' },
  { key: 'alarms', title: '告警', icon: 'alarms' },
  { key: 'me', title: '我的', icon: 'me' },
]

export default function MobileLayout() {
  const cid = useCompanyId()
  const location = useLocation()
  const navigate = useNavigate()
  const outlet = useOutlet()
  const embedded = isMiniProgram()

  useEffect(() => {
    resetCompanyCache('app', cid)
  }, [cid])

  const alarmCount = useQuery({
    ...unprocessedAlarmCountQuery(cid),
    enabled: !embedded,
  })
  const badgeText = alarmCount.data && alarmCount.data > 0 ? formatCensusCount(alarmCount.data) : null

  const page = location.pathname.split('/').at(-1) ?? 'home'
  const searchParams = new URLSearchParams(location.search)
  const isRootTab =
    !embedded && ROOT_TABS.includes(page as RootTab) && !searchParams.has('deviceSn') && !searchParams.has('mode')

  // 保活各 Tab 视图节点 (DOM 与查询常驻)
  const tabsRef = useRef<Partial<Record<RootTab, ReactNode>>>({})
  const scrollPositions = useRef<Record<string, number>>({})
  const latestScroll = useRef(0)
  const restoring = useRef(false)
  const route = useRef({ page, root: isRootTab })

  if (isRootTab && outlet) {
    tabsRef.current[page as RootTab] = outlet
  }

  rememberTabScroll(scrollPositions.current, route.current, { page, root: isRootTab }, latestScroll.current)
  route.current = { page, root: isRootTab }

  useEffect(() => {
    const onScroll = () => {
      if (restoring.current) return
      latestScroll.current = window.scrollY || document.documentElement.scrollTop || 0
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    const y = tabScrollTarget(isRootTab, scrollPositions.current, page)
    restoring.current = true
    window.scrollTo(0, y)
    latestScroll.current = y
    const frame = requestAnimationFrame(() => {
      restoring.current = false
    })
    return () => {
      cancelAnimationFrame(frame)
      restoring.current = false
    }
  }, [isRootTab, page])

  return (
    <div className={`h5-app${isRootTab ? ' has-tabbar' : ''}`} key={cid}>
      <OfflineBanner />

      {/* Tab 页面保活渲染区 */}
      {ROOT_TABS.map((tabKey) => {
        const content = tabsRef.current[tabKey]
        if (!content) return null
        return (
          <div
            key={tabKey}
            className="h5-tab-container"
            data-tab={tabKey}
            style={{ display: isRootTab && page === tabKey ? 'contents' : 'none' }}
          >
            {content}
          </div>
        )
      })}

      {/* 二级页面 / 子路由渲染区 */}
      {!isRootTab && <div className="h5-subpage-container">{outlet}</div>}

      {isRootTab && (
        <nav className="lg-tabbar lg-glass-strong" aria-label="主导航">
          {TAB_ITEMS.map((item) => {
            const active = page === item.key
            return (
              <button
                key={item.key}
                type="button"
                className={`lg-tabbar-item${active ? ' active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate(`/h5/${cid}/${item.key}`)}
              >
                <Icon name={item.icon} size={22} />
                <span>{item.title}</span>
                {item.key === 'alarms' && badgeText && <span className="lg-tabbar-badge">{badgeText}</span>}
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}

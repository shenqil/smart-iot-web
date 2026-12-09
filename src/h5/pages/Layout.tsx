import { resetCompanyCache } from '@shared/queryClient'
import { TabBar } from 'antd-mobile'
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useOutlet } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { isMiniProgram } from '@/shared/miniprogram'
import { Icon, OfflineBanner } from '../ui'
import '../styles/h5.css'
import { rememberTabScroll, tabScrollTarget } from './tabScroll'

const ROOT_TABS = ['home', 'devices', 'alarms', 'me'] as const
type RootTab = (typeof ROOT_TABS)[number]

export default function MobileLayout() {
  const cid = useCompanyId(),
    location = useLocation(),
    navigate = useNavigate(),
    outlet = useOutlet(),
    embedded = isMiniProgram()

  useEffect(() => {
    resetCompanyCache('app', cid)
  }, [cid])

  const page = location.pathname.split('/').at(-1) ?? 'home'
  const isRootTab =
    !embedded && ROOT_TABS.includes(page as RootTab) && !new URLSearchParams(location.search).has('deviceId')

  // 保活各 Tab 视图节点 (DOM 与查询常驻)
  const tabsRef = useRef<Partial<Record<RootTab, ReactNode>>>({})
  const scrollPositions = useRef<Record<string, number>>({})
  const latestScroll = useRef(0)
  const restoring = useRef(false)
  const route = useRef({ page, root: isRootTab })

  if (isRootTab && outlet) {
    tabsRef.current[page as RootTab] = outlet
  }

  // DOM 提交前读取。页面被 display:none 之后，文档滚动会被夹成 0。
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
    <div className={`h5-app ${isRootTab ? 'has-tabbar' : ''}`} key={cid}>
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
        <div className="h5-bottom">
          <TabBar activeKey={page} onChange={(p) => navigate(`/h5/${cid}/${p}`)}>
            {[
              ['home', '首页'],
              ['devices', '设备'],
              ['alarms', '告警'],
              ['me', '我的'],
            ].map(([key, title]) => (
              <TabBar.Item key={key} title={title} icon={<Icon name={key} />} />
            ))}
          </TabBar>
        </div>
      )}
    </div>
  )
}

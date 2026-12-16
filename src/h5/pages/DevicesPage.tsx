import type { AppDevice } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { isMiniProgram } from '@/shared/miniprogram'
import { listDevices } from '../api'
import { DeviceBookmarkCard, DeviceListItem } from '../deviceCards'
import { deviceFilterLabels, readDeviceFilters } from '../filters'
import { preferenceKey, useMobilePreferences } from '../preferences'
import { CompactSwitch, Empty, FilterOptions, Icon, MobileListView, Page, SearchFilterBar, Sheet } from '../ui'
import DevicePage from './DevicePage'

export default function DevicesPage() {
  const [params] = useSearchParams()
  const sn = params.get('deviceSn')?.trim() || null
  return (
    <>
      <div style={{ display: sn ? 'none' : 'contents' }}>
        <DeviceList />
      </div>
      {sn && <DevicePage key={sn} deviceSn={sn} />}
    </>
  )
}

function DeviceList() {
  const cid = useCompanyId()
  const me = useMe()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const isTabActive =
    (location.pathname.endsWith('/devices') || location.pathname.endsWith('/device-list')) && !params.has('deviceSn')
  const currentFilters = readDeviceFilters(params)

  const filtersRef = useRef(currentFilters)
  if (isTabActive) filtersRef.current = currentFilters
  const filters = isTabActive ? currentFilters : filtersRef.current
  const mode = params.get('mode')
  const goal = params.get('goal')

  const [search, setSearch] = useState(params.get('keyword') ?? '')
  const [open, setOpen] = useState(false)
  const [siteSwitchSeq, setSiteSwitchSeq] = useState(0)
  const [shown, setShown] = useState(20)

  const types = useDeviceTypes()
  const sites = useQuery(appSitesQuery(cid))
  const entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])
  const bookmarks = (mode === 'favorites' ? entry?.favorites : entry?.recent) ?? []
  const isBookmarks = ['favorites', 'recent'].includes(mode ?? '')
  const isSubpage = isBookmarks || location.pathname.endsWith('/device-list')
  const embedded = isMiniProgram()

  const siteList = sites.data ?? []
  const hasSites = siteList.length > 0
  const currentSite = siteList.find((s) => s.id === filters.siteId)
  const orphanedSiteFilter = sites.isSuccess && !hasSites && filters.siteId != null

  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'devices', 'mobile-list', filters],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listDevices(cid, { ...filters, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
    enabled: !isBookmarks && isTabActive,
  })

  const keyword = params.get('keyword') ?? ''
  useEffect(() => {
    if (!isTabActive) return
    setSearch(keyword)
  }, [keyword, isTabActive])

  useEffect(() => {
    if (!isTabActive || search === keyword) return
    const timer = setTimeout(() => {
      setParams(
        (old) => {
          const p = new URLSearchParams(old)
          if (search.trim()) p.set('keyword', search.trim())
          else p.delete('keyword')
          return p
        },
        { replace: true },
      )
    }, 360)
    return () => clearTimeout(timer)
  }, [search, keyword, setParams, isTabActive])

  const setFilter = (key: string, value: string) =>
    setParams((old) => {
      const p = new URLSearchParams(old)
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    })

  const selectSite = (nextSiteId: number | undefined) => {
    if (nextSiteId === filters.siteId) return
    setParams(
      (old) => {
        const p = new URLSearchParams(old)
        if (nextSiteId != null) p.set('siteId', String(nextSiteId))
        else p.delete('siteId')
        return p
      },
      { replace: true },
    )
    setSiteSwitchSeq((n) => n + 1)
  }

  const clearFilters = () =>
    setParams((old) => {
      const next = new URLSearchParams()
      const kw = old.get('keyword')
      const sid = old.get('siteId')
      if (kw) next.set('keyword', kw)
      if (sid && !orphanedSiteFilter) next.set('siteId', sid)
      if (goal) next.set('goal', goal)
      return next
    })

  const devices = useMemo(
    () => [...new Map((query.data?.pages.flatMap((p) => p.records ?? []) ?? []).map((d) => [d.deviceSn, d])).values()],
    [query.data?.pages],
  )
  const totalCount = query.data?.pages[0]?.totalCount
  const onlineCount = devices.filter((d) => d.online).length
  const favoriteSns = useMemo(() => new Set((entry?.favorites ?? []).map((f) => f.deviceSn)), [entry?.favorites])

  const toggleFavorite = useCallback(
    (d: AppDevice) => {
      useMobilePreferences.getState().toggle(me.id, cid, { deviceSn: d.deviceSn, name: d.name, siteId: filters.siteId })
    },
    [me.id, cid, filters.siteId],
  )

  const base = `/h5/${cid}`
  const bookmarksFiltered = bookmarks.filter(
    (d) =>
      d.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) ||
      d.deviceSn.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  )
  const modalFilterLabels = deviceFilterLabels(
    { ...filters, siteId: undefined },
    { type: filters.deviceTypeId ? types.nameOf(filters.deviceTypeId) : undefined },
  )
  const summaryFilterLabels = orphanedSiteFilter
    ? deviceFilterLabels(filters, { type: filters.deviceTypeId ? types.nameOf(filters.deviceTypeId) : undefined })
    : modalFilterLabels

  const siteSwitch = !isBookmarks ? (
    sites.isError ? (
      <button
        type="button"
        className="lg-compact-switch-btn lg-glass-strong"
        onClick={() => {
          void sites.refetch()
        }}
      >
        <span>园区重试</span>
      </button>
    ) : hasSites ? (
      <CompactSwitch
        value={filters.siteId != null ? String(filters.siteId) : ''}
        options={[
          { key: '', label: '全部园区' },
          ...siteList.map((item) => ({ key: String(item.id), label: item.name })),
        ]}
        onChange={(v) => selectSite(v ? Number(v) : undefined)}
        ariaLabel="园区"
      />
    ) : undefined
  ) : undefined

  return (
    <Page
      header={isSubpage}
      back={isSubpage}
      scrollResetToken={siteSwitchSeq}
      title={mode === 'favorites' ? '我的关注' : mode === 'recent' ? '最近访问' : '设备'}
      search={
        isSubpage
          ? {
              value: search,
              onChange: setSearch,
              placeholder: isBookmarks
                ? '搜索已保存的设备名称或 SN'
                : currentSite
                  ? `搜索「${currentSite.name}」设备`
                  : '搜索设备名称、SN',
              onFilter: !isBookmarks ? () => setOpen(true) : undefined,
              filterLabel: '筛选设备',
              filterActive: modalFilterLabels.length > 0,
              trailing: siteSwitch,
            }
          : undefined
      }
    >
      {!isSubpage && (
        <>
          <div style={{ paddingInline: 6 }}>
            {!embedded && <h1 className="lg-page-title">设备</h1>}
            <p className="lg-page-sub" style={embedded ? { marginTop: 0 } : undefined}>
              {typeof totalCount === 'number'
                ? `共 ${totalCount} 台 · 当前已载入在线 ${onlineCount} 台`
                : '按园区与类型浏览全部设备'}
            </p>
          </div>
          <SearchFilterBar
            className="lg-page-searchbar"
            value={search}
            onChange={setSearch}
            placeholder={currentSite ? `搜索「${currentSite.name}」设备` : '搜索设备名称、SN'}
            onFilter={() => setOpen(true)}
            filterLabel="筛选设备"
            filterActive={modalFilterLabels.length > 0}
            trailing={siteSwitch}
          />
        </>
      )}

      {isBookmarks ? (
        <>
          <p className="lg-hint lg-hint-light">
            {mode === 'favorites' ? '本账号在当前企业的关注设备' : '本账号在当前企业最近访问的设备'}
          </p>
          {bookmarksFiltered.length ? (
            <div className="lg-metric-grid">
              {bookmarksFiltered.slice(0, shown).map((d) => (
                <div key={d.deviceSn}>
                  <DeviceBookmarkCard bookmark={d} />
                  {mode === 'favorites' && (
                    <button
                      type="button"
                      className="lg-sec-link"
                      style={{ color: '#fff', fontSize: 12, marginTop: 4 }}
                      onClick={() => useMobilePreferences.getState().toggle(me.id, cid, d)}
                    >
                      移除关注
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="lg-card">
              <Empty title="暂无设备" icon={mode === 'favorites' ? 'heart' : 'history'}>
                <Link className="lg-sec-link" to={`${base}/device-list`}>
                  去查看设备
                  <Icon name="chevR" size={15} />
                </Link>
              </Empty>
            </div>
          )}
          {shown < bookmarksFiltered.length && (
            <button type="button" className="lg-btn lg-btn-ghost" onClick={() => setShown((v) => v + 20)}>
              加载更多
            </button>
          )}
        </>
      ) : (
        <div className="lg-device-col">
          <div className="lg-row" style={{ justifyContent: 'space-between', marginBottom: 8, paddingInline: 4 }}>
            <div className="lg-count-line" style={{ margin: 0 }}>
              {currentSite ? currentSite.name : '全部园区'}
              {typeof totalCount === 'number' && !query.isPending ? ` · ${totalCount} 台` : ''}
            </div>
            {summaryFilterLabels.length > 0 && (
              <button
                type="button"
                aria-label="清除筛选"
                className="lg-chip active"
                style={{ minHeight: 28, padding: '3px 10px', fontSize: 11.5 }}
                onClick={clearFilters}
              >
                {summaryFilterLabels.join(' · ')}
                <Icon name="close" size={12} />
              </button>
            )}
          </div>

          <MobileListView
            items={devices}
            renderItem={(d) => (
              <DeviceListItem
                device={d}
                typeName={types.nameOf(d.deviceTypeId)}
                to={`${base}/devices?deviceSn=${encodeURIComponent(d.deviceSn)}${filters.siteId ? `&siteId=${filters.siteId}` : ''}${goal === 'history' && d.sensors.length ? '&tab=history' : ''}`}
                favorite={favoriteSns.has(d.deviceSn)}
                onFavorite={() => toggleFavorite(d)}
              />
            )}
            keyExtractor={(d) => d.deviceSn}
            isPending={query.isPending}
            isError={query.isError}
            error={query.error}
            onRetry={() => {
              void query.refetch()
            }}
            onRefresh={async () => {
              await query.refetch()
            }}
            hasMore={!!query.hasNextPage}
            loadMore={async () => {
              await query.fetchNextPage()
            }}
            emptyTitle={filters.keyword ? '没有匹配的设备' : currentSite ? '当前园区暂无设备' : '当前条件下暂无设备'}
          />
        </div>
      )}

      <Sheet
        title="筛选设备"
        visible={open}
        close={() => setOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="lg-btn lg-btn-ghost"
              style={{ flex: '0 0 108px' }}
              onClick={() => {
                clearFilters()
                setOpen(false)
              }}
            >
              重置
            </button>
            <button type="button" className="lg-btn lg-btn-primary" onClick={() => setOpen(false)}>
              确定
            </button>
          </>
        }
      >
        <FilterOptions
          label="设备类型"
          value={filters.deviceTypeId ? String(filters.deviceTypeId) : ''}
          options={[{ label: '全部', value: '' }, ...types.list.map((t) => ({ label: t.name, value: String(t.id) }))]}
          onChange={(v) => setFilter('deviceTypeId', v)}
        />
        <FilterOptions
          label="告警状态"
          value={filters.hasAlarm ? 'true' : ''}
          options={[
            { label: '全部', value: '' },
            { label: '有未处理告警', value: 'true' },
          ]}
          onChange={(v) => setFilter('hasAlarm', v)}
        />
      </Sheet>
    </Page>
  )
}

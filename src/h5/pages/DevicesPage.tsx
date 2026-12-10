import type { AppDevice } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from 'antd-mobile'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { listDevices } from '../api'
import { DeviceBookmarkCard, DeviceListItem } from '../deviceCards'
import { deviceFilterLabels, positiveId, readDeviceFilters } from '../filters'
import { preferenceKey, useMobilePreferences } from '../preferences'
import { Empty, FilterOptions, Icon, MobileListView, Page, SearchFilterBar, Sheet } from '../ui'
import DevicePage from './DevicePage'

export default function DevicesPage() {
  const [params] = useSearchParams()
  const id = positiveId(params.get('deviceId'))
  return (
    <>
      <div className={id ? 'h5-page-slot is-hidden' : 'h5-page-slot'}>
        <DeviceList />
      </div>
      {id && <DevicePage key={id} id={id} />}
    </>
  )
}

function DeviceList() {
  const cid = useCompanyId(),
    me = useMe(),
    location = useLocation(),
    isTabActive = location.pathname.endsWith('/devices') && !new URLSearchParams(location.search).has('deviceId'),
    [params, setParams] = useSearchParams(),
    currentFilters = readDeviceFilters(params)

  const filtersRef = useRef(currentFilters)
  if (isTabActive) {
    filtersRef.current = currentFilters
  }
  const filters = isTabActive ? currentFilters : filtersRef.current,
    mode = params.get('mode'),
    goal = params.get('goal')
  const [search, setSearch] = useState(params.get('keyword') ?? ''),
    [open, setOpen] = useState(false),
    [siteSwitchSeq, setSiteSwitchSeq] = useState(0)
  const types = useDeviceTypes(),
    sites = useQuery(appSitesQuery(cid)),
    entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])
  const [shown, setShown] = useState(20),
    bookmarks = (mode === 'favorites' ? entry?.favorites : entry?.recent) ?? [],
    isBookmarks = ['favorites', 'recent'].includes(mode ?? '')
  const sitesRef = useRef<HTMLDivElement>(null)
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
    if (!isTabActive || isBookmarks || !sites.isSuccess) return
    const sidebar = sitesRef.current
    const siteKey = filters.siteId == null ? 'all' : String(filters.siteId)
    const item = sidebar?.querySelector<HTMLButtonElement>(`[data-site-key="${siteKey}"]`)
    if (!item || !sidebar) return
    const itemBounds = item.getBoundingClientRect()
    const sidebarBounds = sidebar.getBoundingClientRect()
    sidebar.scrollTop +=
      Math.min(0, itemBounds.top - sidebarBounds.top) + Math.max(0, itemBounds.bottom - sidebarBounds.bottom)
  }, [isTabActive, isBookmarks, sites.isSuccess, filters.siteId])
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
    }, 400)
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
      const keyword = old.get('keyword')
      const siteId = old.get('siteId')
      if (keyword) next.set('keyword', keyword)
      if (siteId && !orphanedSiteFilter) next.set('siteId', siteId)
      if (goal) next.set('goal', goal)
      return next
    })
  const devices = useMemo(
    () => [...new Map((query.data?.pages.flatMap((p) => p.records ?? []) ?? []).map((d) => [d.id, d])).values()],
    [query.data?.pages],
  )
  const totalCount = query.data?.pages[0]?.totalCount
  const favoriteIds = useMemo(() => new Set((entry?.favorites ?? []).map((f) => f.id)), [entry?.favorites])
  const toggleFavorite = useCallback(
    (d: AppDevice) => {
      useMobilePreferences.getState().toggle(me.id, cid, { id: d.id, name: d.name, siteId: filters.siteId })
    },
    [me.id, cid, filters.siteId],
  )

  const base = `/h5/${cid}`,
    bookmarksFiltered = bookmarks.filter((d) => d.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())),
    modalFilterLabels = deviceFilterLabels(
      { ...filters, siteId: undefined },
      { type: filters.deviceTypeId ? types.nameOf(filters.deviceTypeId) : undefined },
    ),
    summaryFilterLabels = orphanedSiteFilter
      ? deviceFilterLabels(filters, { type: filters.deviceTypeId ? types.nameOf(filters.deviceTypeId) : undefined })
      : modalFilterLabels
  return (
    <Page
      className={!isBookmarks ? 'h5-page-split' : undefined}
      scrollResetToken={siteSwitchSeq}
      title={
        mode === 'favorites'
          ? '我的关注'
          : mode === 'recent'
            ? '最近访问'
            : filters.siteId
              ? (currentSite?.name ?? '园区设备')
              : '全部设备'
      }
      back={isBookmarks}
      tools={
        <div className="h5-chrome-tools">
          <SearchFilterBar
            value={search}
            onChange={setSearch}
            placeholder={
              isBookmarks
                ? '搜索已保存的设备名称'
                : currentSite
                  ? `搜索「${currentSite.name}」设备`
                  : '搜索名称、设备 SN'
            }
            onFilter={!isBookmarks ? () => setOpen(true) : undefined}
            filterLabel="筛选设备"
            filterActive={modalFilterLabels.length > 0}
          />
        </div>
      }
    >
      {isBookmarks ? (
        <>
          <p className="h5-muted">
            {mode === 'favorites' ? '本账号在当前企业的关注设备' : '本账号在当前企业最近访问的设备'}
          </p>
          {bookmarksFiltered.length ? (
            <div className="h5-grid-two">
              {bookmarksFiltered.slice(0, shown).map((d) => (
                <div key={d.id}>
                  <DeviceBookmarkCard bookmark={d} />
                  {mode === 'favorites' && (
                    <Button
                      size="mini"
                      fill="none"
                      onClick={() => useMobilePreferences.getState().toggle(me.id, cid, d)}
                    >
                      移除关注
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty title="暂无设备">
              <Link to={`${base}/devices`}>去查看设备</Link>
            </Empty>
          )}
          {shown < bookmarksFiltered.length && (
            <Button block onClick={() => setShown((v) => v + 20)}>
              加载更多
            </Button>
          )}
        </>
      ) : (
        <div className="h5-devices-split">
          {(hasSites || sites.isError) && (
            <div ref={sitesRef} className="h5-devices-sites" role="tablist" aria-label="园区">
              <button
                data-site-key="all"
                type="button"
                role="tab"
                aria-selected={filters.siteId == null}
                className={`h5-switch-site${filters.siteId == null ? ' is-current' : ''}`}
                onClick={() => selectSite(undefined)}
              >
                <span>全部</span>
              </button>
              {sites.isError ? (
                <button
                  type="button"
                  className="h5-devices-sites-retry"
                  onClick={() => {
                    void sites.refetch()
                  }}
                >
                  园区加载失败，点此重试
                </button>
              ) : (
                siteList.map((item) => {
                  const active = item.id === filters.siteId
                  return (
                    <button
                      key={item.id}
                      data-site-key={String(item.id)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`h5-switch-site${active ? ' is-current' : ''}`}
                      onClick={() => selectSite(item.id)}
                    >
                      <span>{item.name}</span>
                    </button>
                  )
                })
              )}
            </div>
          )}
          <div className="h5-devices-pane">
            <div className="h5-devices-pane-head">
              <div className="h5-switch-summary">
                <span>{currentSite ? currentSite.name : filters.siteId ? '当前园区' : '全部园区'}</span>
                {typeof totalCount === 'number' && !query.isPending && <span>共 {totalCount} 台</span>}
              </div>
              {summaryFilterLabels.length > 0 && (
                <div className="h5-filter-summary">
                  {summaryFilterLabels.map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                  <button type="button" className="h5-icon-button" aria-label="清除筛选" onClick={clearFilters}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="h5-devices-list">
              <MobileListView
                items={devices}
                renderItem={(d) => (
                  <DeviceListItem
                    device={d}
                    typeName={types.nameOf(d.deviceTypeId)}
                    to={`${base}/devices?deviceId=${d.id}${filters.siteId ? `&siteId=${filters.siteId}` : ''}${goal === 'history' && d.sensors.length ? '&tab=history' : ''}`}
                    favorite={favoriteIds.has(d.id)}
                    onFavorite={() => toggleFavorite(d)}
                  />
                )}
                keyExtractor={(d) => d.id}
                isPending={query.isPending}
                isError={query.isError}
                error={query.error}
                onRetry={() => {
                  void query.refetch()
                }}
                hasMore={!!query.hasNextPage}
                loadMore={async () => {
                  await query.fetchNextPage()
                }}
                emptyTitle={
                  filters.keyword ? '没有匹配的设备' : currentSite ? '当前园区暂无设备' : '当前条件下暂无设备'
                }
              />
            </div>
          </div>
        </div>
      )}
      <Sheet title="筛选" visible={open} close={() => setOpen(false)}>
        <FilterOptions
          label="类型"
          value={filters.deviceTypeId ? String(filters.deviceTypeId) : ''}
          options={[{ label: '全部', value: '' }, ...types.list.map((t) => ({ label: t.name, value: String(t.id) }))]}
          onChange={(v) => setFilter('deviceTypeId', v)}
        />
        <FilterOptions
          label="告警"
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

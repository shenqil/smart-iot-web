import type { AppDevice } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button, SearchBar } from 'antd-mobile'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { listDevices } from '../api'
import { DeviceBookmarkCard, DeviceListItem } from '../deviceCards'
import { deviceFilterLabels, positiveId, readDeviceFilters } from '../filters'
import { preferenceKey, useMobilePreferences } from '../preferences'
import { Empty, FilterOptions, Icon, MobileListView, Page, Sheet } from '../ui'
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
    [open, setOpen] = useState(false)
  const types = useDeviceTypes(),
    sites = useQuery(appSitesQuery(cid)),
    entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])
  const [shown, setShown] = useState(20),
    bookmarks = (mode === 'favorites' ? entry?.favorites : entry?.recent) ?? [],
    isBookmarks = ['favorites', 'recent'].includes(mode ?? '')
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
  const clearFilters = () =>
    setParams((old) => {
      const next = new URLSearchParams()
      const keyword = old.get('keyword')
      if (keyword) next.set('keyword', keyword)
      if (goal) next.set('goal', goal)
      return next
    })
  const devices = useMemo(
    () => [...new Map((query.data?.pages.flatMap((p) => p.records ?? []) ?? []).map((d) => [d.id, d])).values()],
    [query.data?.pages],
  )
  const favoriteIds = useMemo(() => new Set((entry?.favorites ?? []).map((f) => f.id)), [entry?.favorites])
  const toggleFavorite = useCallback(
    (d: AppDevice) => {
      useMobilePreferences.getState().toggle(me.id, cid, { id: d.id, name: d.name, siteId: filters.siteId })
    },
    [me.id, cid, filters.siteId],
  )

  const base = `/h5/${cid}`,
    bookmarksFiltered = bookmarks.filter((d) => d.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())),
    filterLabels = deviceFilterLabels(filters, {
      site: sites.data?.find((s) => s.id === filters.siteId)?.name,
      type: filters.deviceTypeId ? types.nameOf(filters.deviceTypeId) : undefined,
    })
  return (
    <Page
      title={
        mode === 'favorites'
          ? '我的关注'
          : mode === 'recent'
            ? '最近访问'
            : filters.siteId
              ? (sites.data?.find((s) => s.id === filters.siteId)?.name ?? '园区设备')
              : '全部设备'
      }
      back={isBookmarks}
      right={
        !isBookmarks && (
          <Button fill="none" onClick={() => setOpen(true)} aria-label="筛选设备">
            <Icon name="filter" />
          </Button>
        )
      }
      tools={
        <div className="h5-chrome-tools">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder={isBookmarks ? '搜索已保存的设备名称' : '搜索名称、设备 SN'}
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
        <>
          {filterLabels.length > 0 && (
            <div className="h5-filter-summary">
              {filterLabels.map((label) => (
                <span key={label}>{label}</span>
              ))}
              <button type="button" className="h5-icon-button" aria-label="清除筛选" onClick={clearFilters}>
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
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
            emptyTitle="当前条件下暂无设备"
          />
        </>
      )}
      <Sheet title="筛选" visible={open} close={() => setOpen(false)}>
        <FilterOptions
          label="园区"
          value={filters.siteId ? String(filters.siteId) : ''}
          options={[
            { label: '全部', value: '' },
            ...(sites.data ?? []).map((s) => ({ label: s.name, value: String(s.id) })),
          ]}
          onChange={(v) => setFilter('siteId', v)}
        />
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

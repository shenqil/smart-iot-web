import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { SearchBar } from 'antd-mobile'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { listDevices } from '../api'
import { DeviceStatus } from '../components/DeviceStatus'
import { Failure, Icon, Loading, MobileListView, Sheet } from '../ui'

/** 左侧园区列表，右侧搜索与设备列表联动。 */
export function DeviceSwitcher({
  open,
  close,
  currentId,
  siteId,
}: {
  open: boolean
  close: () => void
  currentId: number
  siteId?: number
}) {
  const cid = useCompanyId(),
    navigate = useNavigate(),
    types = useDeviceTypes()
  const sites = useQuery({ ...appSitesQuery(cid), enabled: open })
  const [site, setSite] = useState<number | undefined>(siteId)
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const activeSiteRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    setSite(siteId)
    setSearch('')
    setKeyword('')
  }, [open, siteId])

  useEffect(() => {
    if (!open || !sites.isSuccess) return
    activeSiteRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open, sites.isSuccess])

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const siteList = sites.data ?? []
  const hasSites = siteList.length > 0
  const currentSite = siteList.find((item) => item.id === site)
  const activeSiteId = currentSite?.id
  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'devices', 'switcher', activeSiteId ?? 'all', keyword],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      listDevices(cid, { siteId: activeSiteId, keyword: keyword || undefined, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
    enabled: open && sites.isSuccess,
  })
  const devices = useMemo(
    () => [
      ...new Map(
        (query.data?.pages.flatMap((page) => page.records ?? []) ?? []).map((device) => [device.id, device]),
      ).values(),
    ],
    [query.data?.pages],
  )
  const totalCount = query.data?.pages[0]?.totalCount

  const selectSite = (nextSite: number | undefined) => {
    if (nextSite === activeSiteId) return
    setSite(nextSite)
    setSearch('')
    setKeyword('')
    if (listRef.current) listRef.current.scrollTop = 0
  }

  return (
    <Sheet title="切换设备" visible={open} close={close} className="h5-switch-sheet">
      {sites.isLoading ? (
        <div className="h5-switch-state">
          <Loading />
        </div>
      ) : sites.isError ? (
        <div className="h5-switch-state">
          <Failure
            error={sites.error}
            retry={() => {
              void sites.refetch()
            }}
          />
        </div>
      ) : (
        <div className="h5-switch-layout">
          {hasSites && (
            <div className="h5-switch-sites" role="tablist" aria-label="园区">
              <button
                ref={activeSiteId == null ? activeSiteRef : undefined}
                type="button"
                role="tab"
                aria-selected={activeSiteId == null}
                className={`h5-switch-site${activeSiteId == null ? ' is-current' : ''}`}
                onClick={() => selectSite(undefined)}
              >
                <span>全部</span>
              </button>
              {siteList.map((item) => {
                const active = item.id === activeSiteId
                return (
                  <button
                    key={item.id}
                    ref={active ? activeSiteRef : undefined}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`h5-switch-site${active ? ' is-current' : ''}`}
                    onClick={() => selectSite(item.id)}
                  >
                    <span>{item.name}</span>
                  </button>
                )
              })}
            </div>
          )}
          <div className="h5-switch-pane">
            <div className="h5-switch-search">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder={currentSite ? `搜索「${currentSite.name}」设备` : '搜索全部设备'}
              />
              <div className="h5-switch-summary">
                <span>{currentSite ? currentSite.name : '全部园区'}</span>
                {typeof totalCount === 'number' && !query.isLoading && <span>共 {totalCount} 台</span>}
              </div>
            </div>
            <div className="h5-switch-list" ref={listRef}>
              <MobileListView
                items={devices}
                keyExtractor={(device) => device.id}
                isPending={query.isLoading}
                isError={query.isError}
                error={query.error}
                onRetry={() => {
                  void query.refetch()
                }}
                hasMore={!!query.hasNextPage}
                loadMore={async () => {
                  await query.fetchNextPage()
                }}
                emptyTitle={keyword ? '没有匹配的设备' : currentSite ? '这个园区没有设备' : '暂无设备'}
                emptyContent=""
                renderItem={(device) => (
                  <button
                    type="button"
                    className={`h5-switch-device${device.id === currentId ? ' is-current' : ''}`}
                    aria-current={device.id === currentId ? 'true' : undefined}
                    onClick={() => {
                      navigate(
                        `/h5/${cid}/devices?deviceId=${device.id}${activeSiteId != null ? `&siteId=${activeSiteId}` : ''}`,
                      )
                      close()
                    }}
                  >
                    <span>
                      <strong>{device.name}</strong>
                      <small>
                        {types.nameOf(device.deviceTypeId)} · SN {device.deviceSn}
                      </small>
                    </span>
                    <span className="h5-switch-mark">
                      {device.id === currentId && <Icon name="check" size={16} />}
                      <DeviceStatus online={device.online} />
                    </span>
                  </button>
                )}
              />
            </div>
          </div>
        </div>
      )}
    </Sheet>
  )
}

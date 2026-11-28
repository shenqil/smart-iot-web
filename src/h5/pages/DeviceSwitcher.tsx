import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { SearchBar } from 'antd-mobile'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { listDevices } from '../api'
import { DeviceStatus } from '../components/DeviceStatus'
import { Icon, MobileListView, Sheet } from '../ui'

/** 先定园区，再列出该园区的设备。搜索只在当前园区内过滤。 */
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
  const [site, setSite] = useState(siteId)
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  useEffect(() => {
    if (!open) return
    setSite(siteId)
    setSearch('')
    setKeyword('')
  }, [open, siteId])
  useEffect(() => {
    if (open && site == null && sites.data?.[0]) setSite(sites.data[0].id)
  }, [open, site, sites.data])
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])
  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'devices', 'switcher', site ?? null, keyword],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      listDevices(cid, { siteId: site, keyword: keyword || undefined, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
    enabled: open && site != null,
  })
  const devices = useMemo(
    () => [
      ...new Map(
        (query.data?.pages.flatMap((page) => page.records ?? []) ?? []).map((device) => [device.id, device]),
      ).values(),
    ],
    [query.data?.pages],
  )
  const noSites = sites.isSuccess && (sites.data?.length ?? 0) === 0
  const waitingForSite = open && sites.isSuccess && !noSites && site == null
  return (
    <Sheet title="切换设备" visible={open} close={close}>
      <div className="h5-switch-head">
        <div className="h5-site-strip" role="tablist" aria-label="园区">
          {(sites.data ?? []).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === site}
              className={item.id === site ? 'is-current' : undefined}
              onClick={() => setSite(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div className="h5-device-search">
          <SearchBar value={search} onChange={setSearch} placeholder="搜索当前园区的设备" />
        </div>
      </div>
      <MobileListView
        items={devices}
        keyExtractor={(device) => device.id}
        isPending={sites.isLoading || waitingForSite || (site != null && query.isLoading)}
        isError={sites.isError || (site != null && query.isError)}
        error={sites.error ?? query.error}
        onRetry={() => {
          void sites.refetch()
          void query.refetch()
        }}
        hasMore={!!query.hasNextPage}
        loadMore={async () => {
          await query.fetchNextPage()
        }}
        emptyTitle={noSites ? '没有园区' : keyword ? '没有匹配的设备' : '这个园区没有设备'}
        emptyContent=""
        renderItem={(device) => (
          <button
            type="button"
            className={`h5-switch-device${device.id === currentId ? ' is-current' : ''}`}
            aria-current={device.id === currentId ? 'true' : undefined}
            onClick={() => {
              navigate(`/h5/${cid}/devices?deviceId=${device.id}&siteId=${site}`)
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
    </Sheet>
  )
}

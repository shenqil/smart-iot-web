import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { listDevices } from '../api'
import { DeviceStatus } from '../components/DeviceStatus'
import { deviceTileStyle } from '../deviceCards'
import { CompactSwitch, Failure, Icon, Loading, MobileListView, SearchFilterBar, Sheet } from '../ui'

export function DeviceSwitcher({
  open,
  close,
  currentSn,
  onSelect,
  siteId,
}: {
  open: boolean
  close: () => void
  currentSn?: string
} & ({ siteId: number; onSelect: (sn: string, siteId: number) => void } | { siteId?: number; onSelect?: undefined })) {
  const cid = useCompanyId()
  const navigate = useNavigate()
  const types = useDeviceTypes()
  const sites = useQuery({ ...appSitesQuery(cid), enabled: open })
  const [site, setSite] = useState<number | undefined>(siteId)
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    if (!open) return
    setSite(siteId)
    setSearch('')
    setKeyword('')
  }, [open, siteId])

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const siteList = sites.data ?? []
  const currentSite = siteList.find((item) => item.id === site)
  const activeSiteId = currentSite?.id ?? (onSelect ? siteId : undefined)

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
        (query.data?.pages.flatMap((page) => page.records ?? []) ?? []).map((device) => [device.deviceSn, device]),
      ).values(),
    ],
    [query.data?.pages],
  )

  const searchHeader =
    !sites.isLoading && !sites.isError ? (
      <SearchFilterBar
        sticky={false}
        value={search}
        onChange={setSearch}
        placeholder={currentSite ? `搜索「${currentSite.name}」设备` : '搜索全部设备'}
        trailing={
          siteList.length > 0 ? (
            <CompactSwitch
              value={activeSiteId != null ? String(activeSiteId) : ''}
              options={[
                ...(onSelect ? [] : [{ key: '', label: '全部园区' }]),
                ...siteList.map((item) => ({ key: String(item.id), label: item.name })),
              ]}
              onChange={(v) => {
                setSite(v ? Number(v) : undefined)
                setSearch('')
                setKeyword('')
              }}
              ariaLabel="园区"
            />
          ) : undefined
        }
      />
    ) : undefined

  return (
    <Sheet title="切换设备" visible={open} close={close} headerExtra={searchHeader}>
      {sites.isLoading ? (
        <Loading />
      ) : sites.isError ? (
        <Failure error={sites.error} retry={() => void sites.refetch()} />
      ) : (
        <MobileListView
          items={devices}
          keyExtractor={(device) => device.deviceSn}
          cardWrap={false}
          isPending={query.isLoading}
          isError={query.isError}
          error={query.error}
          onRetry={() => void query.refetch()}
          hasMore={!!query.hasNextPage}
          loadMore={async () => {
            await query.fetchNextPage()
          }}
          emptyTitle={keyword ? '没有匹配的设备' : '暂无设备'}
          renderItem={(device) => {
            const typeName = types.nameOf(device.deviceTypeId)
            const tile = deviceTileStyle(typeName)
            const isCurrent = device.deviceSn === currentSn
            return (
              <button
                type="button"
                className={`lg-pick-row${isCurrent ? ' sel' : ''}`}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => {
                  if (onSelect) onSelect(device.deviceSn, activeSiteId ?? siteId)
                  else
                    navigate(
                      `/h5/${cid}/devices?deviceSn=${encodeURIComponent(device.deviceSn)}${activeSiteId != null ? `&siteId=${activeSiteId}` : ''}`,
                    )
                  close()
                }}
              >
                <span className="lg-tile lg-tile-sm" style={{ background: tile.bg }}>
                  <Icon name={tile.icon} size={18} />
                </span>
                <span className="lg-grow">
                  <span className="lg-list-name lg-ellipsis">{device.name}</span>
                  <span className="lg-list-sub lg-ellipsis">
                    {typeName} · {device.deviceSn}
                  </span>
                </span>
                <DeviceStatus online={device.online} onlineState={device.onlineState} />
                {isCurrent && (
                  <span style={{ color: 'var(--lg-green)' }}>
                    <Icon name="check" size={18} />
                  </span>
                )}
              </button>
            )
          }}
        />
      )}
    </Sheet>
  )
}

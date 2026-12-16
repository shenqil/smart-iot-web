import { unprocessedAlarmCountsQuery } from '@shared/api/alarm'
import { type AppDevice, appSiteDevicesQuery } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery, type SiteView } from '@shared/api/site'
import { isVideoDeviceType } from '@shared/telemetry/lib/realtime'
import { useQuery } from '@tanstack/react-query'
import { type Map as LeafletMap, latLngBounds } from 'leaflet'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ClusterLayer } from '@/components/map/ClusterLayer'
import { deviceClusterItem, GeofenceLayer } from '@/components/map/DeviceMap'
import { TdtMap } from '@/components/map/TdtMap'
import { parseGeofences } from '@/features/site/tenant/geofence/model'
import { useCompanyId } from '@/hooks/session'
import { isValidLngLat } from '@/lib/tianditu'
import { positiveId } from '../filters'
import { CompactSwitch, Empty, Failure, Icon, Loading } from '../ui'
import { DeviceSwitcher } from './DeviceSwitcher'
import { TabActiveContext } from './Layout'
import { MapDeviceDrawer } from './MapDeviceDrawer'
import '../styles/gis.css'

const statuses = { online: '在线', offline: '离线', alarm: '告警' }
type Status = keyof typeof statuses
const located = (d: AppDevice): d is AppDevice & { longitude: number; latitude: number } =>
  isValidLngLat(d.longitude, d.latitude)

export default function MapPage() {
  return useContext(TabActiveContext) ? <ActiveMap /> : null
}

function ActiveMap() {
  const [selection, setSelection] = useState<{ siteId: number; sn: string }>()
  const [params, setParams] = useSearchParams()
  const cid = useCompanyId()
  const sites = useQuery(appSitesQuery(cid))
  const siteId = positiveId(params.get('siteId'))
  const list = sites.data ?? []
  const site = siteId == null ? list[0] : list.find((item) => item.id === siteId)
  const activeId = site?.id
  useEffect(() => {
    setSelection((prev) => (prev?.siteId === activeId ? prev : undefined))
  }, [activeId])
  if (sites.isPending) return <Loading />
  if (sites.isError && !sites.data) return <Failure error={sites.error} retry={() => void sites.refetch()} />
  if (!list.length) return <Empty title="暂无园区" icon="pin" />
  const changeSite = (id: number) => setParams({ siteId: String(id) }, { replace: true })
  return (
    <main className="gis-page">
      <div className="gis-site lg-glass-strong">
        <Icon name="pin" size={18} />
        <CompactSwitch
          ariaLabel="切换园区"
          placeholder="请选择园区"
          value={String(site?.id ?? siteId)}
          options={list.map((item) => ({ key: String(item.id), label: item.name }))}
          onChange={(value) => {
            setSelection(undefined)
            changeSite(Number(value))
          }}
        />
      </div>
      {site ? (
        <SiteMap
          key={site.id}
          site={site}
          selected={selection?.siteId === site.id ? selection.sn : undefined}
          setSelected={(sn, siteId = site.id) => setSelection(sn == null ? undefined : { siteId, sn })}
          changeSite={changeSite}
        />
      ) : (
        <Empty title="没有这个园区" icon="pin" />
      )}
    </main>
  )
}

function SiteMap({
  site,
  selected,
  setSelected,
  changeSite,
}: {
  site: SiteView
  selected?: string
  setSelected: (sn?: string, siteId?: number) => void
  changeSite: (id: number) => void
}) {
  const cid = useCompanyId()
  const siteId = site.id
  const deviceQuery = appSiteDevicesQuery(cid, siteId, 100)
  const devices = useQuery(deviceQuery)
  const census = useQuery(unprocessedAlarmCountsQuery(cid, { siteId }))
  const types = useDeviceTypes()
  const [map, setMap] = useState<LeafletMap | null>(null)

  const [filter, setFilter] = useState<Status>()
  const [search, setSearch] = useState(false)
  const rows = devices.data ?? []
  const points = rows.filter(located)
  const alarms = new Map<string, number>()
  for (const group of census.data?.sites ?? []) {
    if (group.siteId !== siteId) continue
    for (const d of group.devices) alarms.set(d.deviceSn, Math.max(alarms.get(d.deviceSn) ?? 0, d.count))
  }
  const matches = (d: AppDevice, key: Status) =>
    key === 'alarm' ? (alarms.get(d.deviceSn) ?? 0) > 0 : key === 'online' ? d.online : !d.online
  const shown = filter ? points.filter((d) => matches(d, filter)) : points
  const areas = useMemo(() => parseGeofences(site.properties), [site.properties])
  const current = rows.find((d) => d.deviceSn === selected)
  const frame = () => {
    const coords: [number, number][] = shown.map((d) => [d.latitude, d.longitude])
    if (!filter) for (const area of areas) for (const [lng, lat] of area.ring) coords.push([lat, lng])
    if (!coords.length && isValidLngLat(site.longitude, site.latitude))
      coords.push([site.latitude ?? 0, site.longitude ?? 0])
    if (coords.length)
      map?.fitBounds(latLngBounds(coords), {
        paddingTopLeft: [40, 104],
        paddingBottomRight: [40, 190],
        maxZoom: 17,
        animate: false,
      })
  }
  const ready = !!devices.data
  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅初次加载和切换筛选时调整视野，轮询不打断拖动
  useEffect(() => {
    if (ready && (!current || !located(current))) frame()
  }, [ready, filter, map])
  const lat = current?.latitude
  const lng = current?.longitude
  useEffect(() => {
    if (selected == null || !map || lat == null || lng == null || !isValidLngLat(lng, lat)) return
    const zoom = Math.max(17, map.getZoom())
    const center = map.project([lat, lng], zoom).add([0, map.getSize().y * 0.22])
    map.setView(map.unproject(center, zoom), zoom, { animate: false })
  }, [map, selected, lat, lng])
  if (devices.isError && !devices.data) return <Failure error={devices.error} retry={() => void devices.refetch()} />
  const items = shown.map((d) => {
    const type = d.deviceTypeId == null ? undefined : types.byId.get(d.deviceTypeId)
    return deviceClusterItem(
      {
        ...d,
        id: d.deviceSn,
        alarms: alarms.get(d.deviceSn) ?? 0,
        typeName: type?.name,
        iconUrl: type?.iconUrl || undefined,
      },
      { theme: 'light', selected: selected === d.deviceSn, onClick: () => setSelected(d.deviceSn) },
    )
  })
  const center: [number, number] | undefined = isValidLngLat(site.longitude, site.latitude)
    ? [site.latitude ?? 0, site.longitude ?? 0]
    : undefined
  const base = (
    <div className="gis-base">
      <TdtMap
        height="100%"
        layer="img"
        center={center}
        zoom={center ? 16 : 4}
        mapRef={setMap}
        zoomControl={false}
        showLayerControl={false}
        onClick={() => setSelected(undefined)}
      >
        <GeofenceLayer areas={areas} />
        <ClusterLayer items={items} maxClusterRadius={42} />
      </TdtMap>
    </div>
  )
  if (devices.isPending)
    return (
      <>
        {base}
        <div role="status" className="gis-empty lg-glass-strong">
          正在加载设备…
        </div>
      </>
    )
  return (
    <>
      {base}
      <button
        type="button"
        className="gis-search lg-glass-strong lg-press"
        aria-label="搜索设备"
        onClick={() => setSearch(true)}
      >
        <Icon name="search" size={20} />
      </button>
      {search && (
        <DeviceSwitcher
          open
          currentSn={selected}
          siteId={siteId}
          close={() => setSearch(false)}
          onSelect={(sn, id) => {
            setFilter(undefined)
            setSelected(sn, id)
            if (id !== siteId) changeSite(id)
          }}
        />
      )}
      {!current && (
        <>
          {!shown.length && (
            <div className="gis-empty lg-glass-strong">
              {filter ? '没有符合条件的设备' : rows.length ? '这些设备还没有坐标' : '暂无设备'}
            </div>
          )}
          <div className="gis-tools lg-glass-strong">
            <button type="button" className="lg-icon-btn" aria-label="放大" onClick={() => map?.zoomIn()}>
              <Icon name="plus" size={18} />
            </button>
            <button type="button" className="lg-icon-btn" aria-label="缩小" onClick={() => map?.zoomOut()}>
              <Icon name="minus" size={18} />
            </button>
            <button type="button" className="lg-icon-btn" aria-label="恢复视野" onClick={frame}>
              <Icon name="fullscreen" size={18} />
            </button>
          </div>
          <div className="gis-stats lg-glass-strong">
            {(Object.keys(statuses) as Status[]).map((key) => {
              const unavailable = key === 'alarm' && !census.data
              return (
                <button
                  key={key}
                  className={`lg-chip${key === filter ? ' active' : ''}`}
                  type="button"
                  disabled={unavailable}
                  aria-pressed={key === filter}
                  onClick={() => setFilter(filter === key ? undefined : key)}
                >
                  <i data-status={key} />
                  {statuses[key]} <b>{unavailable ? '—' : points.filter((d) => matches(d, key)).length}</b>
                </button>
              )
            })}
          </div>
        </>
      )}
      {current && (
        <MapDeviceDrawer
          key={current.deviceSn}
          device={current}
          deviceQueryKey={deviceQuery.queryKey}
          typeName={types.nameOf(current.deviceTypeId)}
          camera={isVideoDeviceType(types.nameOf(current.deviceTypeId))}
          close={() => setSelected(undefined)}
        />
      )}
    </>
  )
}

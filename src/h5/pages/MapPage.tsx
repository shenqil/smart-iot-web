import { unprocessedAlarmCountsQuery } from '@shared/api/alarm'
import { type AppDevice, appSiteDevicesQuery } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSiteSpatialQuery, appSitesQuery, type SiteView } from '@shared/api/site'
import {
  type BaseLayerKind,
  ClusterLayer,
  calcLngLatBounds,
  computeZoneDeviceStats,
  DEFAULT_25D_PITCH,
  deviceClusterItem,
  GeoMap,
  type LngLat,
  type MapInstance,
  SpatialLayer,
  spatialFeaturesCoords,
} from '@shared/map'
import { isVideoDeviceType } from '@shared/telemetry/lib/realtime'
import { useQuery } from '@tanstack/react-query'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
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
  const spatial = useQuery(appSiteSpatialQuery(cid, siteId))
  const census = useQuery(unprocessedAlarmCountsQuery(cid, { siteId }))
  const types = useDeviceTypes()
  const [map, setMap] = useState<MapInstance | null>(null)
  const [is3D, setIs3D] = useState(false)
  const [layer, setLayer] = useState<BaseLayerKind>('img')

  const [filter, setFilter] = useState<Status>()
  const [search, setSearch] = useState(false)
  const rows = devices.data ?? []
  const points = rows.filter(located)
  const alarms = useMemo(() => {
    const map = new Map<string, number>()
    for (const group of census.data?.sites ?? []) {
      if (group.siteId !== siteId) continue
      for (const d of group.devices) map.set(d.deviceSn, Math.max(map.get(d.deviceSn) ?? 0, d.count))
    }
    return map
  }, [census.data, siteId])
  const matches = (d: AppDevice, key: Status) =>
    key === 'alarm' ? (alarms.get(d.deviceSn) ?? 0) > 0 : key === 'online' ? d.online : !d.online
  const shown = filter ? points.filter((d) => matches(d, filter)) : points
  const features = spatial.data?.features ?? []

  const alarmZoneIds = useMemo(() => {
    const stats = computeZoneDeviceStats(
      features,
      points.map((d) => ({
        id: d.deviceSn,
        online: d.online,
        alarms: alarms.get(d.deviceSn) ?? 0,
        longitude: d.longitude,
        latitude: d.latitude,
      })),
    )
    const ids = new Set<string>()
    for (const [id, st] of stats) if (st.alarmDevices > 0) ids.add(id)
    return ids
  }, [features, points, alarms])

  const current = rows.find((d) => d.deviceSn === selected)
  const frame = () => {
    const coords: LngLat[] = shown.map((d): LngLat => [d.longitude, d.latitude])
    if (!filter) coords.push(...spatialFeaturesCoords(features))
    if (!coords.length && isValidLngLat(site.longitude, site.latitude))
      coords.push([site.longitude ?? 0, site.latitude ?? 0])
    const bounds = calcLngLatBounds(coords)
    if (bounds) {
      const isSinglePoint =
        Math.abs(bounds.getEast() - bounds.getWest()) < 1e-6 && Math.abs(bounds.getNorth() - bounds.getSouth()) < 1e-6
      if (isSinglePoint) {
        const c = bounds.getCenter()
        map?.jumpTo({
          center: [c.lng, c.lat],
          zoom: 17,
          pitch: is3D ? DEFAULT_25D_PITCH : 0,
          bearing: 0,
        })
      } else {
        map?.fitBounds(bounds, {
          padding: { left: 40, top: 104, right: 40, bottom: 190 },
          maxZoom: 19,
          pitch: is3D ? DEFAULT_25D_PITCH : 0,
          bearing: 0,
          duration: 0,
        })
      }
    }
  }
  const ready = !!devices.data && !spatial.isPending
  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅初次加载 (含空间要素) 和切换筛选时调整视野，轮询不打断拖动
  useEffect(() => {
    if (ready && (!current || !located(current))) frame()
  }, [ready, filter, map])
  const lat = current?.latitude
  const lng = current?.longitude
  useEffect(() => {
    if (selected == null || !map || lat == null || lng == null || !isValidLngLat(lng, lat)) return
    const zoom = Math.max(18, map.getZoom())
    const h = map.getContainer().clientHeight || 800
    map.easeTo({
      center: [lng, lat],
      zoom,
      offset: [0, -h * 0.22],
      duration: 0,
    })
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
  const center: LngLat | undefined = isValidLngLat(site.longitude, site.latitude)
    ? [site.longitude ?? 0, site.latitude ?? 0]
    : undefined
  const base = (
    <div className="gis-base">
      <GeoMap
        height="100%"
        layer={layer}
        center={center}
        zoom={center ? 16.5 : 4}
        pitch={is3D ? DEFAULT_25D_PITCH : 0}
        onPitchChange={(p) => setIs3D(p >= 15)}
        touchPitchIn2D={false}
        mapRef={setMap}
        zoomControl={false}
        showLayerControl={false}
        onClick={() => setSelected(undefined)}
      >
        <SpatialLayer features={features} overlay={spatial.data?.overlay} alarmIds={alarmZoneIds} />
        <ClusterLayer items={items} maxClusterRadius={42} />
      </GeoMap>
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
            <button
              type="button"
              className="lg-icon-btn"
              aria-label="切换底图"
              onClick={() => setLayer((l) => (l === 'img' ? 'vec' : 'img'))}
            >
              <span style={{ fontSize: 12, fontWeight: 700 }}>{layer === 'img' ? '影像' : '矢量'}</span>
            </button>
            <button
              type="button"
              className="lg-icon-btn"
              aria-label="切换立体视角"
              aria-pressed={is3D}
              onClick={() => setIs3D((v) => !v)}
            >
              <span style={{ fontSize: 12, fontWeight: 750 }}>{is3D ? '3D' : '2D'}</span>
            </button>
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

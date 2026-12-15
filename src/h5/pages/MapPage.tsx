import { unprocessedAlarmCountsQuery } from '@shared/api/alarm'
import type { AppDevice } from '@shared/api/device'
import { appSiteDevicesQuery } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { latLngBounds } from 'leaflet'
import { useEffect, useState } from 'react'
import { Marker, Polygon, Tooltip, useMap } from 'react-leaflet'
import { Link, useSearchParams } from 'react-router'
import { deviceGlyphKind, deviceMarkerIcon, deviceMarkerTitle } from '@/components/map/markers'
import { TdtMap } from '@/components/map/TdtMap'
import { type GeofenceArea, parseGeofences } from '@/features/site/tenant/geofence/model'
import { useCompanyId } from '@/hooks/session'
import { isValidLngLat } from '@/lib/tianditu'
import { DeviceStatus } from '../components/DeviceStatus'
import { deviceTileStyle } from '../deviceCards'
import { positiveId } from '../filters'
import { Card, Choice, Empty, Failure, Icon, Loading, Page } from '../ui'

const MAP_DEVICE_PAGES = 100

export default function MapPage() {
  const cid = useCompanyId()
  const [params, setParams] = useSearchParams()
  const sites = useQuery(appSitesQuery(cid))
  const requested = positiveId(params.get('siteId'))
  const known = sites.data?.find((item) => item.id === requested)
  const site = requested == null ? sites.data?.[0] : known
  const siteMissing = requested != null && sites.isSuccess && known == null
  const devices = useQuery({ ...appSiteDevicesQuery(cid, site?.id ?? 0, MAP_DEVICE_PAGES), enabled: site != null })
  const census = useQuery({
    ...unprocessedAlarmCountsQuery(cid, { siteId: site?.id }),
    enabled: site != null,
  })
  const types = useDeviceTypes()
  const areas = site ? parseGeofences(site.properties) : []
  const center =
    site && isValidLngLat(site.longitude, site.latitude)
      ? ([site.latitude ?? 0, site.longitude ?? 0] as [number, number])
      : undefined
  const rows = devices.data ?? []
  const alarmsOf = alarmCounts(census.data?.sites, site?.id)
  const located = rows.filter((device) => isValidLngLat(device.longitude, device.latitude))
  const unlocated = rows.filter((device) => !isValidLngLat(device.longitude, device.latitude))
  const points = [
    ...areas.flatMap((area) => area.ring.map(([lng, lat]) => [lat, lng] as [number, number])),
    ...located.map((device) => [device.latitude ?? 0, device.longitude ?? 0] as [number, number]),
  ]
  const [selection, setSelection] = useState<{ siteId: number; deviceSn: string } | null>(null)
  const selected =
    selection && selection.siteId === site?.id
      ? rows.find((device) => device.deviceSn === selection.deviceSn)
      : undefined

  useEffect(() => {
    if (requested != null || !sites.data?.length) return
    setParams({ siteId: String(sites.data[0].id) }, { replace: true })
  }, [requested, sites.data, setParams])

  return (
    <Page title="设备分布">
      {sites.isPending ? (
        <Loading />
      ) : sites.isError ? (
        <Failure error={sites.error} retry={() => void sites.refetch()} />
      ) : !sites.data?.length ? (
        <Card>
          <Empty title="暂无园区" icon="pin" />
        </Card>
      ) : (
        <>
          <Card className="lg-card-tight">
            <Choice
              label="切换园区"
              value={site ? String(site.id) : ''}
              options={sites.data.map((item) => ({ label: item.name, value: String(item.id) }))}
              onChange={(value) => {
                setSelection(null)
                setParams({ siteId: value }, { replace: true })
              }}
            />
          </Card>

          {siteMissing ? (
            <Card>
              <Empty title="没有这个园区" icon="pin" />
            </Card>
          ) : devices.isPending ? (
            <Loading />
          ) : devices.isError ? (
            <Failure error={devices.error} retry={() => void devices.refetch()} />
          ) : (
            <>
              <p className="lg-page-sub" style={{ marginTop: -4 }}>
                {rows.length} 台设备 · 已定位 {located.length} 台 · 无坐标 {unlocated.length} 台
              </p>
              {!points.length && !center ? (
                <Card>
                  <Empty title={rows.length ? '这些设备还没有坐标' : '这个园区还没有可显示的位置'} icon="pin" />
                </Card>
              ) : (
                <div className="lg-map-wrap" key={site?.id} style={{ marginBottom: 14 }}>
                  <TdtMap height="100%" center={center} zoom={center ? 16 : 4}>
                    <Fences areas={areas} />
                    {located.map((device) => {
                      const type = device.deviceTypeId == null ? undefined : types.byId.get(device.deviceTypeId)
                      const kind = deviceGlyphKind(type?.name)
                      const alarms = alarmsOf.get(device.deviceSn) ?? 0
                      return (
                        <Marker
                          key={device.deviceSn}
                          position={[device.latitude ?? 0, device.longitude ?? 0]}
                          icon={deviceMarkerIcon({
                            name: device.name,
                            online: device.online,
                            alarms,
                            kind,
                            iconUrl: type?.iconUrl || undefined,
                            theme: 'light',
                          })}
                          title={deviceMarkerTitle({ name: device.name, online: device.online, alarms, kind })}
                          eventHandlers={{
                            click: () => site && setSelection({ siteId: site.id, deviceSn: device.deviceSn }),
                          }}
                        />
                      )
                    })}
                    <Frame points={points} center={center} />
                  </TdtMap>

                  {selected && site && (
                    <div className="lg-map-card lg-glass-strong">
                      <div className="lg-row">
                        <span
                          className="lg-tile lg-tile-sm"
                          style={{ background: deviceTileStyle(types.nameOf(selected.deviceTypeId)).bg }}
                        >
                          <Icon name={deviceTileStyle(types.nameOf(selected.deviceTypeId)).icon} size={18} />
                        </span>
                        <div className="lg-grow">
                          <div className="lg-row" style={{ gap: 6 }}>
                            <b className="lg-ellipsis">{selected.name}</b>
                            <DeviceStatus online={selected.online} onlineState={selected.onlineState} />
                          </div>
                          <div className="lg-list-sub lg-ellipsis">
                            {types.nameOf(selected.deviceTypeId)} · {selected.deviceSn}
                            {(alarmsOf.get(selected.deviceSn) ?? 0) > 0
                              ? ` · ${alarmsOf.get(selected.deviceSn)} 条告警`
                              : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="lg-search-clear"
                          aria-label="关闭卡片"
                          onClick={() => setSelection(null)}
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                      <div className="lg-row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                        <DeviceLinks cid={cid} siteId={site.id} device={selected} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {unlocated.length > 0 && site && (
                <Card title={`未设置坐标（${unlocated.length}）`} className="lg-card-tight">
                  {unlocated.map((device, i) => (
                    <div key={device.deviceSn}>
                      {i > 0 && <div className="lg-divider" />}
                      <div className="lg-list-row">
                        <div className="lg-grow">
                          <div className="lg-list-name">{device.name}</div>
                          <div className="lg-list-sub">
                            {types.nameOf(device.deviceTypeId)} · {device.deviceSn}
                          </div>
                        </div>
                        <DeviceLinks cid={cid} siteId={site.id} device={device} />
                      </div>
                    </div>
                  ))}
                </Card>
              )}
            </>
          )}
        </>
      )}
    </Page>
  )
}

function DeviceLinks({ cid, siteId, device }: { cid: number; siteId: number; device: AppDevice }) {
  const sn = encodeURIComponent(device.deviceSn)
  return (
    <div className="lg-row" style={{ gap: 10, flex: 'none' }}>
      <Link className="lg-sec-link" to={`/h5/${cid}/alarm-list?deviceSn=${sn}&processed=false&siteId=${siteId}`}>
        告警
      </Link>
      <Link className="lg-sec-link" to={`/h5/${cid}/devices?siteId=${siteId}&deviceSn=${sn}`}>
        详情
        <Icon name="chevR" size={14} />
      </Link>
    </div>
  )
}

function alarmCounts(
  sites: { siteId: number; devices: { deviceSn: string; count: number }[] }[] | undefined,
  siteId: number | undefined,
) {
  const counts = new Map<string, number>()
  const site = sites?.find((item) => item.siteId === siteId)
  for (const device of site?.devices ?? []) counts.set(device.deviceSn, device.count)
  return counts
}

const FENCE_LABEL_PANE = 'siot-fence-label'

function Fences({ areas }: { areas: GeofenceArea[] }) {
  const map = useMap()
  if (!areas.length) return null
  const pane = map.getPane(FENCE_LABEL_PANE) ?? map.createPane(FENCE_LABEL_PANE)
  pane.style.zIndex = '450'
  pane.style.pointerEvents = 'none'
  return (
    <>
      {areas.map((area) => (
        <Polygon
          key={area.id}
          interactive={false}
          positions={area.ring.map(([lng, lat]) => [lat, lng])}
          pathOptions={{ color: '#0891b2', weight: 2, fillColor: '#06b6d4', fillOpacity: 0.16 }}
        >
          <Tooltip permanent direction="center" pane={FENCE_LABEL_PANE} className="siot-fence-label" opacity={1}>
            <span title={area.name}>{area.name}</span>
          </Tooltip>
        </Polygon>
      ))}
    </>
  )
}

function Frame({ points, center }: { points: [number, number][]; center?: [number, number] }) {
  const map = useMap()
  const sig = `${center?.join(',') ?? ''}|${points.map((point) => point.join(',')).join(';')}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: 只在园区内容变化时适配视野
  useEffect(() => {
    if (points.length) {
      map.fitBounds(latLngBounds(points), { padding: [28, 28], maxZoom: 17 })
      return
    }
    if (center) map.setView(center, 16)
  }, [map, sig])
  return null
}

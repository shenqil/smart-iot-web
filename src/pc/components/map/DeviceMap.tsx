import {
  ClusterLayer,
  computeZoneDeviceStats,
  deviceClusterItem,
  FitBounds,
  featureRings,
  formatArea,
  GeoMap,
  type LngLat,
  MapLegend,
  MapPopup,
  polygonAreaSqMeters,
  polygonVisualCenter,
  type SiteSpatial,
  SPATIAL_KIND_LABEL,
  type SpatialCamera,
  SpatialLayer,
  spatialFeaturesCoords,
  useOptionalMap,
} from '@shared/map'
import { useEffect, useMemo, useRef, useState } from 'react'

export interface DeviceMapPoint {
  id: string
  name: string
  online: boolean
  /** 未处理告警数 */
  alarms: number
  longitude: number | null
  latitude: number | null
  /** 设备类型名称 (选内置图标) 与字典图标 */
  typeName?: string
  iconUrl?: string
}

type Located = DeviceMapPoint & { longitude: number; latitude: number }
const isLocated = (d: DeviceMapPoint): d is Located => d.longitude != null && d.latitude != null

function SiteCenterView({ center: [lng, lat], zoom }: { center: LngLat; zoom: number }) {
  const map = useOptionalMap()
  useEffect(() => {
    map?.jumpTo({ center: [lng, lat], zoom })
  }, [map, lng, lat, zoom])
  return null
}

/** 空间沙盘异步返回默认视角后，仅在首次到达时飞入管理员设定的 2.5D 构图 */
function ApplySpatialCamera({ camera }: { camera?: SpatialCamera }) {
  const map = useOptionalMap()
  const appliedRef = useRef('')
  const sig = camera ? `${camera.center[0]},${camera.center[1]},${camera.zoom},${camera.pitch},${camera.bearing}` : ''

  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅在默认视角首次加载或变更时应用一次
  useEffect(() => {
    if (!map || !camera || !sig || appliedRef.current === sig) return
    appliedRef.current = sig
    map.easeTo({
      center: camera.center as LngLat,
      zoom: camera.zoom,
      pitch: camera.pitch,
      bearing: camera.bearing,
      duration: 450,
    })
  }, [map, sig])

  return null
}

/**
 * 设备标点 + 聚合 + 图例 + 2.5D 空间要素 (支持告警区域高亮 + 点击区域查看概览与定位设备)
 */
export function DeviceMap({
  devices,
  height = 320,
  fill = false,
  onSelect,
  selectedId,
  spatial,
  center,
  zoom,
}: {
  devices: DeviceMapPoint[]
  height?: number | string
  /** 地图区占满父级剩余高度；父级需是有确定高度的 flex / grid 容器 */
  fill?: boolean
  onSelect?: (id: string) => void
  selectedId?: string | null
  spatial?: SiteSpatial | null
  /** 没有设备定位和空间要素时的中心，[经度, 纬度] */
  center?: LngLat
  zoom?: number
}) {
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
  const located = useMemo(() => devices.filter(isLocated), [devices])
  const unlocated = devices.length - located.length
  const features = spatial?.features ?? []
  const camera = spatial?.camera

  const zoneStats = useMemo(() => computeZoneDeviceStats(features, located), [features, located])
  const alarmZoneIds = useMemo(() => {
    const ids = new Set<string>()
    for (const [id, st] of zoneStats) if (st.alarmDevices > 0) ids.add(id)
    return ids
  }, [zoneStats])

  const selectedZone = selectedZoneId ? zoneStats.get(selectedZoneId) : undefined
  const selectedZoneAnchor = useMemo(() => {
    if (!selectedZone) return null
    const rings = featureRings(selectedZone.feature)
    return rings.length ? polygonVisualCenter(rings) : null
  }, [selectedZone])

  const points: LngLat[] = useMemo(
    () => [...located.map((d): LngLat => [d.longitude, d.latitude]), ...spatialFeaturesCoords(features)],
    [located, features],
  )
  const items = located.map((d) =>
    deviceClusterItem(d, {
      theme: 'light',
      selected: d.id === selectedId,
      onClick: onSelect
        ? () => {
            setSelectedZoneId(null)
            onSelect(d.id)
          }
        : undefined,
    }),
  )

  const initialCenter = (camera?.center as LngLat | undefined) ?? center
  const initialZoom = camera?.zoom ?? (center ? (zoom ?? 16) : zoom)
  const initialPitch = camera?.pitch ?? 0
  const initialBearing = camera?.bearing ?? 0

  const map = (
    <GeoMap
      height={fill ? '100%' : height}
      center={initialCenter}
      zoom={initialZoom}
      defaultPitch={initialPitch}
      bearing={initialBearing}
      defaultLayer="img"
      onClick={() => setSelectedZoneId(null)}
    >
      <SpatialLayer
        features={features}
        overlay={spatial?.overlay}
        alarmIds={alarmZoneIds}
        selectedId={selectedZoneId}
        onFeatureClick={(f) => setSelectedZoneId((cur) => (cur === f.id ? null : f.id))}
      />
      <ClusterLayer items={items} />
      <ApplySpatialCamera camera={camera} />
      {!camera && <FitBounds points={points} maxZoom={19} padding={{ top: 84, right: 40, bottom: 24, left: 40 }} />}
      {!camera && center && points.length === 0 && <SiteCenterView center={center} zoom={zoom ?? 16} />}
      {selectedZone && selectedZoneAnchor && (
        <MapPopup
          key={selectedZone.feature.id}
          position={selectedZoneAnchor}
          offset={[0, -18]}
          closeButton
          closeOnClick={false}
          onClose={() => setSelectedZoneId(null)}
        >
          <div className="min-w-52 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-medium text-sm">
              <span className="truncate">{selectedZone.feature.properties.name}</span>
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {SPATIAL_KIND_LABEL[selectedZone.feature.properties.kind]}
              </span>
            </div>
            <div className="text-fg-secondary">
              面积：{formatArea(polygonAreaSqMeters(featureRings(selectedZone.feature)))}
              {selectedZone.feature.properties.kind !== 'area' && ` · 高 ${selectedZone.feature.properties.height}m`}
            </div>
            <div className="flex items-center gap-3">
              <span>设备 {selectedZone.total}</span>
              <span className="text-emerald-600">在线 {selectedZone.online}</span>
              {selectedZone.alarmCount > 0 && (
                <span className="font-medium text-red-600">告警 {selectedZone.alarmCount}</span>
              )}
            </div>
            {selectedZone.devices.length > 0 && onSelect && (
              <div className="max-h-28 space-y-1 overflow-y-auto border-slate-200 border-t pt-1.5">
                {selectedZone.devices.slice(0, 6).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded border-0 bg-transparent px-1 py-0.5 text-left hover:bg-slate-100"
                    onClick={() => {
                      setSelectedZoneId(null)
                      onSelect(d.id)
                    }}
                  >
                    <span className="truncate">{d.name}</span>
                    <span className={d.alarms > 0 ? 'text-red-600' : d.online ? 'text-emerald-600' : 'text-slate-400'}>
                      {d.alarms > 0 ? `${d.alarms} 告警` : d.online ? '在线' : '离线'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </MapPopup>
      )}
    </GeoMap>
  )
  return (
    <div className={fill ? 'layout-fill min-h-0 flex-1' : undefined}>
      <div className={fill ? 'relative isolate min-h-0 flex-1' : 'relative isolate'}>
        {fill ? <div className="absolute inset-0">{map}</div> : map}
        <MapLegend
          theme="light"
          items={['online', 'offline', 'alarm', 'cluster']}
          className="pointer-events-none absolute bottom-2 left-2 z-[10]"
        />
      </div>
      {unlocated > 0 && (
        <div className="mt-2 shrink-0 text-fg-tertiary text-xs">{unlocated} 台设备未定位，不在地图上显示</div>
      )}
    </div>
  )
}

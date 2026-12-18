import {
  type BaseLayerKind,
  ClusterLayer,
  calcLngLatBounds,
  computeZoneDeviceStats,
  DEFAULT_25D_PITCH,
  deviceClusterItem,
  type FitPadding,
  featureRings,
  formatArea,
  GeoMap,
  type LngLat,
  type LocatedDevicePoint,
  type MapInstance,
  MapPopup,
  polygonAreaSqMeters,
  polygonVisualCenter,
  type SiteSpatial,
  SPATIAL_KIND_LABEL,
  SpatialLayer,
  spatialFeaturesCoords,
  useOptionalMap,
} from '@shared/map'
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { SiteView } from '@/features/site/api'

export type ScreenMapPoint = LocatedDevicePoint

/** 设备坐标加上空间要素顶点，供视野框选 */
function fitCoords(spatial: SiteSpatial | null | undefined, points: readonly ScreenMapPoint[]): LngLat[] {
  return [...points.map((p): LngLat => [p.longitude, p.latitude]), ...spatialFeaturesCoords(spatial?.features ?? [])]
}

/**
 * 复位大屏视角：
 * - 若管理员已保存园区默认 2.5D 展示视角 (spatial.camera)，优先飞入该最佳构图
 * - 否则按设备与空间要素自动 fitBounds，或飞入园区中心
 */
export function fitSite(
  map: MapInstance,
  site: SiteView,
  spatial: SiteSpatial | null | undefined,
  points: readonly ScreenMapPoint[],
  padding: FitPadding,
  pitch = map.getPitch(),
  preferCamera = true,
) {
  if (preferCamera && spatial?.camera) {
    const cam = spatial.camera
    map.easeTo({
      center: cam.center as LngLat,
      zoom: cam.zoom,
      pitch: cam.pitch,
      bearing: cam.bearing,
      duration: 500,
    })
    return
  }
  const bounds = calcLngLatBounds(fitCoords(spatial, points))
  if (bounds) {
    const isSinglePoint =
      Math.abs(bounds.getEast() - bounds.getWest()) < 1e-6 && Math.abs(bounds.getNorth() - bounds.getSouth()) < 1e-6
    if (isSinglePoint) {
      const c = bounds.getCenter()
      map.easeTo({ center: [c.lng, c.lat], zoom: 17, pitch, bearing: 0, duration: 450 })
    } else {
      map.fitBounds(bounds, { padding, maxZoom: 19, pitch, bearing: 0, duration: 450 })
    }
  } else if (site.latitude != null && site.longitude != null) {
    map.easeTo({ center: [site.longitude, site.latitude], zoom: 16.5, pitch, bearing: 0, duration: 450 })
  }
}

const padKey = (p: FitPadding) => `${p.left},${p.top},${p.right},${p.bottom}`

/**
 * 仅在切换园区且空间/设备首次就绪时执行一次视野定位；
 * 之后设备轮询、卡片展开或窗口微调不再打断用户的手动旋转与浏览视角。
 */
function InitialSiteFit({
  site,
  spatial,
  spatialReady,
  devicesReady,
  points,
  padding,
  pitch,
}: {
  site: SiteView
  spatial?: SiteSpatial | null
  spatialReady: boolean
  devicesReady: boolean
  points: ScreenMapPoint[]
  padding: FitPadding
  pitch: number
}) {
  const map = useOptionalMap()
  const fittedSiteRef = useRef<number | null>(null)
  const applyFit = useEffectEvent(() => {
    if (!map) return
    fitSite(map, site, spatial, points, padding, pitch, true)
  })

  useEffect(() => {
    if (!map || !spatialReady || !devicesReady) return
    if (fittedSiteRef.current === site.id) return
    fittedSiteRef.current = site.id
    applyFit()
  }, [map, site.id, spatialReady, devicesReady])

  return null
}

/** 选中设备在面板后面时平移到可见安全区；底部卡片变化时再移一次 */
function KeepVisible({ point, padding }: { point: ScreenMapPoint | undefined; padding: FitPadding }) {
  const map = useOptionalMap()
  const sig = `${point?.id ?? ''}|${padKey(padding)}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: 只在选中设备或避让变化时
  useEffect(() => {
    if (!map || !point) return
    const el = map.getContainer()
    const maxX = el.clientWidth - padding.right
    const maxY = el.clientHeight - padding.bottom
    if (maxX <= padding.left || maxY <= padding.top) return
    const p = map.project([point.longitude, point.latitude])
    const dx = p.x < padding.left ? p.x - padding.left - 24 : p.x > maxX ? p.x - maxX + 24 : 0
    const dy = p.y < padding.top ? p.y - padding.top - 36 : p.y > maxY ? p.y - maxY + 24 : 0
    if (dx !== 0 || dy !== 0) map.panBy([dx, dy], { duration: 320 })
  }, [sig, map])
  return null
}

/**
 * 大屏 2.5D 地图：
 * - 优先使用园区保存的默认最佳 2.5D 视角 (spatial.camera)，支持 2D/2.5D 双向同步
 * - 区域内设备有未处理告警时自动高亮红态，点击 3D 体块/区域可查看区域概览并快速聚焦设备
 */
export function ScreenMap({
  mapRef,
  layer,
  initialPitch = DEFAULT_25D_PITCH,
  onPitchChange,
  site,
  spatial,
  spatialReady,
  devicesReady,
  points,
  selectedId,
  isCamera,
  onPick,
  onPickCamera,
  padding,
  bubbleId,
  onBubbleClose,
  renderBubble,
}: {
  mapRef: RefObject<MapInstance | null>
  layer: BaseLayerKind
  /** 仅用于未保存 camera 时的初始/复位俯仰角，不强制覆盖园区自定义 camera.pitch */
  initialPitch?: number
  onPitchChange?: (pitch: number) => void
  site: SiteView
  spatial?: SiteSpatial | null
  spatialReady: boolean
  devicesReady: boolean
  points: ScreenMapPoint[]
  selectedId: string | null
  isCamera: (id: string) => boolean
  onPick: (id: string) => void
  onPickCamera: (id: string) => void
  padding: FitPadding
  /** 显示气泡的标点 (null 不显示) */
  bubbleId: string | null
  onBubbleClose: () => void
  renderBubble: (p: ScreenMapPoint) => ReactNode
}) {
  const [selectedZoneSel, setSelectedZoneSel] = useState<{ siteId: number; id: string } | null>(null)
  const features = spatial?.features ?? []
  const selectedZoneId = selectedZoneSel?.siteId === site.id ? selectedZoneSel.id : null
  const setSelectedZoneId = (next: string | null | ((cur: string | null) => string | null)) => {
    setSelectedZoneSel((prev) => {
      const cur = prev?.siteId === site.id ? prev.id : null
      const resolved = typeof next === 'function' ? next(cur) : next
      return resolved ? { siteId: site.id, id: resolved } : null
    })
  }

  const zoneStats = useMemo(() => computeZoneDeviceStats(features, points), [features, points])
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

  const items = points.map((p) =>
    deviceClusterItem(p, {
      theme: 'dark',
      selected: p.id === selectedId,
      onClick: () => {
        setSelectedZoneId(null)
        if (isCamera(p.id)) onPickCamera(p.id)
        else onPick(p.id)
      },
    }),
  )
  const selected = points.find((p) => p.id === selectedId)
  const bubbleAt = points.find((p) => p.id === bubbleId)
  const siteLocated = site.latitude != null && site.longitude != null

  return (
    <GeoMap
      mapRef={mapRef}
      variant="screen"
      height="100%"
      layer={layer}
      defaultPitch={initialPitch}
      onPitchChange={onPitchChange}
      zoomControl={false}
      center={siteLocated ? [site.longitude as number, site.latitude as number] : undefined}
      zoom={siteLocated ? 16.5 : 5}
      onClick={() => {
        setSelectedZoneId(null)
        onBubbleClose()
      }}
    >
      <SpatialLayer
        features={features}
        overlay={spatial?.overlay}
        variant="screen"
        alarmIds={alarmZoneIds}
        selectedId={selectedZoneId}
        onFeatureClick={(f) => {
          onBubbleClose()
          setSelectedZoneId((cur) => (cur === f.id ? null : f.id))
        }}
      />
      <ClusterLayer items={items} maxClusterRadius={40} />
      <InitialSiteFit
        site={site}
        spatial={spatial}
        spatialReady={spatialReady}
        devicesReady={devicesReady}
        points={points}
        padding={padding}
        pitch={initialPitch}
      />
      <KeepVisible point={selected} padding={padding} />
      {bubbleAt && (
        <MapPopup
          key={bubbleAt.id}
          position={[bubbleAt.longitude, bubbleAt.latitude]}
          offset={[0, bubbleAt.id === selectedId ? -76 : -64]}
          closeButton={false}
          closeOnClick
          className="screen-bubble"
          onClose={onBubbleClose}
        >
          {renderBubble(bubbleAt)}
        </MapPopup>
      )}
      {selectedZone && selectedZoneAnchor && (
        <MapPopup
          key={`zone-${selectedZone.feature.id}`}
          position={selectedZoneAnchor}
          offset={[0, -20]}
          closeButton={false}
          closeOnClick={false}
          className="screen-bubble"
          onClose={() => setSelectedZoneId(null)}
        >
          <div className="min-w-52 space-y-1.5 text-[#e6f1f8] text-xs">
            <div className="flex items-center justify-between gap-2 font-medium text-sm">
              <span className="truncate">{selectedZone.feature.properties.name}</span>
              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-cyan-200">
                {SPATIAL_KIND_LABEL[selectedZone.feature.properties.kind]}
              </span>
            </div>
            <div className="text-white/70">
              面积：{formatArea(polygonAreaSqMeters(featureRings(selectedZone.feature)))}
              {selectedZone.feature.properties.kind !== 'area' && ` · 高 ${selectedZone.feature.properties.height}m`}
            </div>
            <div className="flex items-center gap-3">
              <span>设备 {selectedZone.total}</span>
              <span className="text-emerald-300">在线 {selectedZone.online}</span>
              {selectedZone.alarmCount > 0 && (
                <span className="font-medium text-red-400">告警 {selectedZone.alarmCount}</span>
              )}
            </div>
            {selectedZone.devices.length > 0 && (
              <div className="max-h-28 space-y-1 overflow-y-auto border-white/15 border-t pt-1.5">
                {selectedZone.devices.slice(0, 6).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded border-0 bg-transparent px-1 py-0.5 text-left text-white/90 hover:bg-white/10"
                    onClick={() => {
                      setSelectedZoneId(null)
                      if (isCamera(d.id)) onPickCamera(d.id)
                      else onPick(d.id)
                    }}
                  >
                    <span className="truncate">{d.name}</span>
                    <span className={d.alarms > 0 ? 'text-red-400' : d.online ? 'text-emerald-300' : 'text-white/45'}>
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
}

import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl'
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react'
import { registerInteractiveLayers, useOptionalMap } from './context'
import {
  buildFenceWallGeometry,
  closeRing,
  formatArea,
  type GeoJsonPolygon,
  polygonAreaSqMeters,
  polygonVisualCenter,
} from './geometry'
import { MapMarker } from './MapMarker'
import {
  featureRings,
  SPATIAL_ALARM_PALETTE,
  SPATIAL_PALETTE,
  type SpatialFeature,
  type SpatialOverlay,
  spatialSceneSignature,
} from './spatial'
import { whenStyleReady } from './style'
import { OVERLAY_ANCHOR_LAYER } from './types'

type GeoJsonData = Parameters<GeoJSONSource['setData']>[0]

function buildGroundGeoJson(
  features: readonly SpatialFeature[],
  isScreen: boolean,
  alarmIds?: ReadonlySet<string>,
  selectedId?: string | null,
): GeoJsonData {
  return {
    type: 'FeatureCollection',
    features: features.flatMap((f) => {
      const rings = featureRings(f)
      if (!rings.length) return []
      const pal = SPATIAL_PALETTE[f.properties.color] ?? SPATIAL_PALETTE.cyan
      const isAlarm = Boolean(alarmIds?.has(f.id))
      const isSelected = f.id === selectedId
      const kind = f.properties.kind
      const fillColor = isAlarm ? SPATIAL_ALARM_PALETTE.fill : pal.fill
      const lineColor = isAlarm ? SPATIAL_ALARM_PALETTE.line : isScreen ? pal.line : pal.fill
      let fillOpacity = kind === 'building' ? 0.26 : kind === 'area' ? (isScreen ? 0.2 : 0.22) : isScreen ? 0.08 : 0.1
      if (isAlarm) fillOpacity = Math.min(0.42, fillOpacity + 0.14)
      else if (isSelected) fillOpacity = Math.min(0.38, fillOpacity + 0.1)

      return [
        {
          type: 'Feature' as const,
          properties: {
            id: f.id,
            kind,
            fillColor,
            lineColor,
            fillOpacity,
            lineWidth: isAlarm ? 3 : isSelected ? 2.8 : isScreen ? 2.2 : 2,
          },
          geometry: {
            type: 'Polygon' as const,
            coordinates: rings.map(closeRing),
          },
        },
      ]
    }),
  }
}

function buildExtrusionGeoJson(
  features: readonly SpatialFeature[],
  isScreen: boolean,
  alarmIds?: ReadonlySet<string>,
  selectedId?: string | null,
): GeoJsonData {
  return {
    type: 'FeatureCollection',
    features: features.flatMap((f) => {
      const kind = f.properties.kind
      if (kind === 'area') return []
      const rings = featureRings(f)
      if (!rings.length) return []
      const pal = SPATIAL_PALETTE[f.properties.color] ?? SPATIAL_PALETTE.cyan
      const isAlarm = Boolean(alarmIds?.has(f.id))
      const isSelected = f.id === selectedId
      const color = isAlarm
        ? isScreen
          ? SPATIAL_ALARM_PALETTE.line
          : SPATIAL_ALARM_PALETTE.fill
        : isSelected || isScreen
          ? pal.line
          : pal.fill

      const geometry: GeoJsonPolygon | null =
        kind === 'building'
          ? {
              type: 'Polygon' as const,
              coordinates: rings.map(closeRing),
            }
          : buildFenceWallGeometry(rings[0])
      if (!geometry) return []

      return [
        {
          type: 'Feature' as const,
          properties: {
            id: f.id,
            kind,
            color,
            height: f.properties.height,
            baseHeight: kind === 'building' ? (f.properties.baseHeight ?? 0) : 0,
          },
          geometry,
        },
      ]
    }),
  }
}

/** 2°~22° 俯仰角区间线性插值，消除 2D/2.5D 切换时 3D 图层硬跳变闪烁 */
function pitchExtrusionFactor(pitch: number): number {
  return Math.min(1, Math.max(0, (pitch - 2) / 20))
}

/**
 * 园区 2.5D 空间要素渲染图层 (PC / 大屏 / H5 共用)：
 * - fence (电子围栏)：地面微光 + 锐利边界，倾斜时沿边界平滑升起无缝单多边形空心光墙
 * - building (立体建筑/大棚)：倾斜时按 height/baseHeight 平滑升起带光照垂直渐变的实心 3D 体块
 * - area (地面分区/地块)：纯地面着色与描边，不拉高
 * - 单一 map.on('click'/'mousemove') + queryRenderedFeatures 取最顶层要素，避免多层重复触发与 GeoMap.onClick 抵消
 * - Hover 走独立高亮过滤层，不重算围栏墙带几何
 */
export function SpatialLayer({
  features,
  overlay,
  variant = 'light',
  showLabels = true,
  alarmIds,
  selectedId,
  onFeatureClick,
}: {
  features: readonly SpatialFeature[]
  overlay?: SpatialOverlay | null
  variant?: 'light' | 'screen'
  showLabels?: boolean
  /** 包含未处理告警设备的空间要素 ID 集合 */
  alarmIds?: ReadonlySet<string>
  /** 当前高亮选中的空间要素 ID */
  selectedId?: string | null
  /** 点击空间要素 (3D 体块 / 区域 / 标签) 时回调 */
  onFeatureClick?: (feature: SpatialFeature) => void
}) {
  const map = useOptionalMap()
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const groundSrcId = `siot-sp-gnd-${rawId}`
  const volSrcId = `siot-sp-vol-${rawId}`
  const overlaySrcId = `siot-sp-ovl-${rawId}`
  const hoverLineId = `${groundSrcId}-hover`
  const isScreen = variant === 'screen'
  const interactive = Boolean(onFeatureClick)
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const featureMap = useMemo(() => new Map(features.map((f) => [f.id, f])), [features])
  const alarmSig = alarmIds ? Array.from(alarmIds).sort().join(',') : ''
  const sig = `${spatialSceneSignature({ features })}|${alarmSig}|${selectedId ?? ''}`

  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅内容/告警/选中态变更时重算几何，hover 不触发重算
  const groundGeo = useMemo(() => buildGroundGeoJson(features, isScreen, alarmIds, selectedId), [sig, isScreen])
  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅内容/告警/选中态变更时重算立体几何
  const volGeo = useMemo(() => buildExtrusionGeoJson(features, isScreen, alarmIds, selectedId), [sig, isScreen])

  const latestGroundRef = useRef(groundGeo)
  const latestVolRef = useRef(volGeo)
  useEffect(() => {
    latestGroundRef.current = groundGeo
    latestVolRef.current = volGeo
  }, [groundGeo, volGeo])

  const emitClick = useEffectEvent((id: string) => {
    const f = featureMap.get(id)
    if (f) onFeatureClick?.(f)
  })

  // 预留：贴地正射影像 / 平面图叠加层
  const overlaySig = overlay ? JSON.stringify(overlay) : ''
  // biome-ignore lint/correctness/useExhaustiveDependencies: overlaySig 完整表达叠加配置变更
  useEffect(() => {
    if (!map || !overlay?.url || overlay.bounds.length !== 4) return
    const layerId = `${overlaySrcId}-layer`
    let disposed = false
    const cancelReady = whenStyleReady(map, () => {
      if (disposed || map.getSource(overlaySrcId)) return
      map.addSource(overlaySrcId, {
        type: 'image',
        url: overlay.url,
        coordinates: overlay.bounds as [[number, number], [number, number], [number, number], [number, number]],
      })
      map.addLayer(
        {
          id: layerId,
          type: 'raster',
          source: overlaySrcId,
          paint: { 'raster-opacity': overlay.opacity ?? 0.95 },
        },
        map.getLayer(OVERLAY_ANCHOR_LAYER) ? OVERLAY_ANCHOR_LAYER : undefined,
      )
    })
    return () => {
      disposed = true
      cancelReady()
      try {
        if (map.getStyle()) {
          if (map.getLayer(layerId)) map.removeLayer(layerId)
          if (map.getSource(overlaySrcId)) map.removeSource(overlaySrcId)
        }
      } catch {
        // 地图销毁期间忽略异常
      }
    }
  }, [map, overlaySrcId, overlaySig])

  useEffect(() => {
    if (!map) return
    const fillId = `${groundSrcId}-fill`
    const lineId = `${groundSrcId}-line`
    const fenceWallId = `${volSrcId}-wall`
    const buildingId = `${volSrcId}-bldg`
    const hitLayers = [buildingId, fenceWallId, fillId]

    const unregisterHit = interactive ? registerInteractiveLayers(map, hitLayers) : () => {}

    let disposed = false
    let hoverCursorActive = false

    const setPointerCursor = (active: boolean) => {
      if (hoverCursorActive === active) return
      hoverCursorActive = active
      try {
        map.getCanvas().style.cursor = active ? 'pointer' : ''
      } catch {
        // 地图销毁期间忽略
      }
    }

    const queryTopFeatureId = (e: MapMouseEvent): string | null => {
      const target = e.originalEvent?.target
      if (target instanceof Element && target.closest('.maplibregl-marker, .maplibregl-popup, .maplibregl-ctrl')) {
        return null
      }
      const existing = hitLayers.filter((id) => Boolean(map.getLayer(id)))
      if (!existing.length) return null
      try {
        const hits = map.queryRenderedFeatures(e.point, { layers: existing })
        const id = hits[0]?.properties?.id
        return typeof id === 'string' ? id : null
      } catch {
        return null
      }
    }

    const syncPitch = () => {
      if (disposed) return
      const factor = pitchExtrusionFactor(map.getPitch())
      if (map.getLayer(fenceWallId)) {
        map.setPaintProperty(fenceWallId, 'fill-extrusion-opacity', factor * (isScreen ? 0.64 : 0.54))
      }
      if (map.getLayer(buildingId)) {
        map.setPaintProperty(buildingId, 'fill-extrusion-opacity', factor * (isScreen ? 0.8 : 0.76))
      }
    }

    const onMapMove = (e: MapMouseEvent) => {
      const id = queryTopFeatureId(e)
      setPointerCursor(Boolean(id))
      setHoveredId((prev) => (prev === id ? prev : id))
    }

    const onMapClick = (e: MapMouseEvent) => {
      const id = queryTopFeatureId(e)
      if (id) emitClick(id)
    }

    const cancelReady = whenStyleReady(map, () => {
      if (disposed || map.getSource(groundSrcId)) return
      map.addSource(groundSrcId, { type: 'geojson', data: latestGroundRef.current })
      map.addSource(volSrcId, { type: 'geojson', data: latestVolRef.current })

      map.addLayer({
        id: fillId,
        type: 'fill',
        source: groundSrcId,
        paint: {
          'fill-color': ['to-color', ['get', 'fillColor'], '#06b6d4'],
          'fill-opacity': ['to-number', ['get', 'fillOpacity'], 0.12],
        },
      })
      map.addLayer({
        id: lineId,
        type: 'line',
        source: groundSrcId,
        paint: {
          'line-color': ['to-color', ['get', 'lineColor'], '#22d3ee'],
          'line-width': ['to-number', ['get', 'lineWidth'], isScreen ? 2.2 : 2],
        },
      })
      // 独立 hover 高亮描边层：鼠标移动时只改 filter，零几何重算
      map.addLayer({
        id: hoverLineId,
        type: 'line',
        source: groundSrcId,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'line-color': isScreen ? '#ffffff' : '#0f172a',
          'line-width': 3.2,
          'line-opacity': 0.85,
        },
      })
      const initialFactor = pitchExtrusionFactor(map.getPitch())
      map.addLayer({
        id: fenceWallId,
        type: 'fill-extrusion',
        source: volSrcId,
        filter: ['==', ['get', 'kind'], 'fence'],
        paint: {
          'fill-extrusion-color': ['to-color', ['get', 'color'], '#22d3ee'],
          'fill-extrusion-height': ['to-number', ['get', 'height'], 5],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': initialFactor * (isScreen ? 0.64 : 0.54),
        },
      })
      map.addLayer({
        id: buildingId,
        type: 'fill-extrusion',
        source: volSrcId,
        filter: ['==', ['get', 'kind'], 'building'],
        paint: {
          'fill-extrusion-color': ['to-color', ['get', 'color'], '#64748b'],
          'fill-extrusion-height': ['to-number', ['get', 'height'], 12],
          'fill-extrusion-base': ['to-number', ['get', 'baseHeight'], 0],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': initialFactor * (isScreen ? 0.8 : 0.76),
        },
      })
      if (interactive) {
        map.on('mousemove', onMapMove)
        map.on('click', onMapClick)
      }
      syncPitch()
    })
    map.on('pitch', syncPitch)

    return () => {
      disposed = true
      unregisterHit()
      cancelReady()
      map.off('pitch', syncPitch)
      if (interactive) {
        map.off('mousemove', onMapMove)
        map.off('click', onMapClick)
      }
      setPointerCursor(false)
      try {
        if (map.getStyle()) {
          for (const id of [buildingId, fenceWallId, hoverLineId, lineId, fillId]) {
            if (map.getLayer(id)) map.removeLayer(id)
          }
          if (map.getSource(volSrcId)) map.removeSource(volSrcId)
          if (map.getSource(groundSrcId)) map.removeSource(groundSrcId)
        }
      } catch {
        // 地图销毁期间忽略图层移除异常
      }
    }
  }, [map, groundSrcId, volSrcId, hoverLineId, isScreen, interactive])

  useEffect(() => {
    if (!map) return
    ;(map.getSource(groundSrcId) as GeoJSONSource | undefined)?.setData(groundGeo)
    ;(map.getSource(volSrcId) as GeoJSONSource | undefined)?.setData(volGeo)
  }, [map, groundSrcId, volSrcId, groundGeo, volGeo])

  useEffect(() => {
    if (!map?.getLayer(hoverLineId)) return
    map.setFilter(hoverLineId, ['==', ['get', 'id'], hoveredId ?? ''])
  }, [map, hoverLineId, hoveredId])

  const labelItems = useMemo(() => {
    if (!showLabels || !features.length) return []
    return features.flatMap((f) => {
      const rings = featureRings(f)
      if (!rings.length) return []
      return [
        {
          feature: f,
          anchor: polygonVisualCenter(rings),
          areaText: formatArea(polygonAreaSqMeters(rings), true),
        },
      ]
    })
  }, [features, showLabels])

  if (!labelItems.length) return null

  return labelItems.map(({ feature, anchor, areaText }) => {
    const pal = SPATIAL_PALETTE[feature.properties.color] ?? SPATIAL_PALETTE.cyan
    const isAlarm = Boolean(alarmIds?.has(feature.id))
    const isSelected = feature.id === selectedId
    const borderColor = isAlarm ? SPATIAL_ALARM_PALETTE.line : isScreen ? pal.line : pal.fill
    return (
      <MapMarker
        key={feature.id}
        position={anchor}
        interactive={interactive}
        zIndex={isAlarm ? 30 : isSelected ? 20 : 10}
        onClick={interactive ? () => onFeatureClick?.(feature) : undefined}
      >
        <div
          className={`siot-spatial-label ${isScreen ? 'is-screen' : ''} ${isAlarm ? 'is-alarm' : ''} ${
            isSelected ? 'is-selected' : ''
          } ${interactive ? 'is-interactive' : ''}`}
          style={{ borderColor }}
        >
          {isAlarm && <span className="siot-spatial-label__dot" aria-hidden />}
          <span className="truncate" title={feature.properties.name}>
            {feature.properties.name}
          </span>
          {feature.properties.kind === 'building' ? (
            <span className="siot-spatial-label__tag">{feature.properties.height}m</span>
          ) : (
            <span className="siot-spatial-label__tag">{areaText}</span>
          )}
        </div>
      </MapMarker>
    )
  })
}

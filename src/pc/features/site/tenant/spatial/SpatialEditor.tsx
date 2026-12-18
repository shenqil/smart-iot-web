import {
  calcLngLatBounds,
  featureRings,
  formatArea,
  type LngLat,
  MAX_SPATIAL_FEATURES,
  type MapInstance,
  MapMarker,
  polygonAreaSqMeters,
  polygonVisualCenter,
  SPATIAL_PALETTE,
  type SpatialColorKey,
  type SpatialFeature,
  type SpatialKind,
  spatialFeaturesCoords,
  spatialSceneSignature,
  useMap,
  whenStyleReady,
} from '@shared/map'
import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef } from 'react'
import {
  type GeoJSONStoreFeatures,
  type HexColor,
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { notify } from '@/app/notify'
import { type FeatureMeta, featuresFromSnapshot, toTerraDrawFeature } from './model'

export interface SpatialEditorHandle {
  remove: (id: string) => void
  select: (id: string) => void
  replaceAll: (features: readonly SpatialFeature[]) => void
  cancelDraw: () => void
}

export type DrawTool = 'rectangle' | 'polygon' | 'select'

/** 与后端 1~64 字符 ID 约束对齐，兼容外部导入的非 UUID 要素 ID (避免 TerraDraw 默认 36 位限制静默丢弃要素) */
export const SPATIAL_ID_STRATEGY = {
  isValidId: (id: string | number): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 64,
  getId: (): string =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
}

function resolveDrawColor(
  feature: GeoJSONStoreFeatures,
  metaMap: ReadonlyMap<string, FeatureMeta>,
  fallback: Pick<FeatureMeta, 'kind' | 'color'>,
): { fill: HexColor; line: HexColor; opacity: number; lineWidth: number } {
  const id = feature.id != null ? String(feature.id) : ''
  const known = id ? metaMap.get(id) : undefined
  const colorKey = known?.color ?? (feature.properties?.color as SpatialColorKey | undefined) ?? fallback.color
  const kind = known?.kind ?? (feature.properties?.kind as SpatialKind | undefined) ?? fallback.kind
  const pal = SPATIAL_PALETTE[colorKey] ?? SPATIAL_PALETTE.cyan
  const opacity = kind === 'building' ? 0.34 : kind === 'area' ? 0.24 : 0.14
  const lineWidth = kind === 'fence' ? 3 : 2
  return {
    fill: pal.fill as HexColor,
    line: pal.fill as HexColor,
    opacity,
    lineWidth,
  }
}

/**
 * 空间要素 2D 绘制编辑器 (TerraDraw + MapLibre GL Adapter)：
 * - 显式配置与后端对齐的 idStrategy (1~64 字符)，防止导入要素或非 UUID ID 被静默丢弃
 * - 按要素真实 color / kind 动态着色，并实时在视觉中心叠加名称与面积标签 (所见即所得)
 * - 拖拽/绘制过程与 finish 提交分离历史基线，保证 Undo 一次撤回整次操作
 */
export function SpatialEditor({
  ref,
  features,
  tool,
  fallback,
  selectedId,
  onFeatures,
  onSelect,
  onToolChange,
}: {
  ref?: Ref<SpatialEditorHandle>
  features: readonly SpatialFeature[]
  tool: DrawTool
  fallback: Pick<FeatureMeta, 'kind' | 'height' | 'baseHeight' | 'color'>
  selectedId: string | null
  onFeatures: (features: SpatialFeature[], commitHistory: boolean, historyBase?: SpatialFeature[]) => void
  onSelect: (id: string | null) => void
  onToolChange: (tool: DrawTool) => void
}) {
  const map = useMap()
  const drawRef = useRef<TerraDraw | null>(null)
  const publishedSigRef = useRef('')
  /** 记录上一次稳定提交的要素快照，供 finish 压入 Undo 栈，避免被 120ms change 节流破坏 */
  const committedSnapshotRef = useRef<SpatialFeature[]>([...features])
  const metaMapRef = useRef<Map<string, FeatureMeta>>(new Map())
  const fallbackRef = useRef(fallback)

  const metaMap = useMemo(() => new Map(features.map((f) => [f.id, f.properties])), [features])

  useEffect(() => {
    metaMapRef.current = metaMap
  }, [metaMap])

  useEffect(() => {
    fallbackRef.current = fallback
  }, [fallback])

  const getInitialFeatures = useEffectEvent(() => features)
  const getTool = useEffectEvent(() => tool)
  const emitFeatures = useEffectEvent(
    (next: SpatialFeature[], commitHistory: boolean, historyBase?: SpatialFeature[]) => {
      onFeatures(next, commitHistory, historyBase)
    },
  )
  const emitSelect = useEffectEvent((id: string | null) => {
    onSelect(id)
  })
  const emitToolChange = useEffectEvent((next: DrawTool) => {
    onToolChange(next)
  })

  useImperativeHandle(ref, () => ({
    remove: (id) => {
      const draw = drawRef.current
      if (!draw?.enabled) return
      try {
        draw.removeFeatures([id])
        committedSnapshotRef.current = committedSnapshotRef.current.filter((f) => f.id !== id)
      } catch {
        // 忽略已删除要素
      }
    },
    select: (id) => {
      const draw = drawRef.current
      if (!draw?.enabled) return
      if (draw.getMode() !== 'select') {
        draw.setMode('select')
        emitToolChange('select')
      }
      try {
        draw.selectFeature(id)
      } catch {
        // 要素尚未写入画布时忽略
      }
    },
    replaceAll: (nextFeatures) => {
      const draw = drawRef.current
      committedSnapshotRef.current = [...nextFeatures]
      if (!draw?.enabled) return
      const existing = draw.getSnapshot().flatMap((f) => (f.id != null ? [f.id] : []))
      if (existing.length) draw.removeFeatures(existing)
      metaMapRef.current = new Map(nextFeatures.map((f) => [f.id, f.properties]))
      if (nextFeatures.length) {
        const res = draw.addFeatures(nextFeatures.map(toTerraDrawFeature))
        const failed = res.filter((r) => !r.valid)
        if (failed.length) {
          notify.warning(`有 ${failed.length} 个要素几何不符合绘制规范，未能在 2D 画布显示`)
        }
      }
      publishedSigRef.current = spatialSceneSignature({ features: [...nextFeatures] })
    },
    cancelDraw: () => {
      const draw = drawRef.current
      if (!draw?.enabled) return
      if (draw.getMode() !== 'select') {
        draw.setMode('select')
        emitToolChange('select')
      } else if (selectedId) {
        try {
          draw.deselectFeature(selectedId)
        } catch {
          // 忽略取消选中异常
        }
      }
    },
  }))

  useEffect(() => {
    let disposed = false
    let throttleTimer: number | undefined

    const startDraw = () => {
      if (disposed) return
      map.doubleClickZoom.disable()

      const styleFor = (f: GeoJSONStoreFeatures) => resolveDrawColor(f, metaMapRef.current, fallbackRef.current)
      const dynamicPolygonStyles = {
        fillColor: (f: GeoJSONStoreFeatures) => styleFor(f).fill,
        fillOpacity: (f: GeoJSONStoreFeatures) => styleFor(f).opacity,
        outlineColor: (f: GeoJSONStoreFeatures) => styleFor(f).line,
        outlineWidth: (f: GeoJSONStoreFeatures) => styleFor(f).lineWidth,
      }

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        idStrategy: SPATIAL_ID_STRATEGY,
        modes: [
          new TerraDrawRectangleMode({
            styles: dynamicPolygonStyles,
            validation: ValidateNotSelfIntersecting,
          }),
          new TerraDrawPolygonMode({
            styles: {
              ...dynamicPolygonStyles,
              closingPointColor: '#ffffff',
              closingPointWidth: 4,
              closingPointOutlineColor: '#0e7490',
              closingPointOutlineWidth: 2,
            },
            validation: ValidateNotSelfIntersecting,
          }),
          new TerraDrawSelectMode({
            flags: {
              polygon: {
                feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } },
              },
              rectangle: {
                feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } },
              },
            },
            styles: {
              selectedPolygonColor: (f: GeoJSONStoreFeatures) => styleFor(f).fill,
              selectedPolygonFillOpacity: (f: GeoJSONStoreFeatures) => Math.min(0.45, styleFor(f).opacity + 0.1),
              selectedPolygonOutlineColor: '#0f172a',
              selectedPolygonOutlineWidth: 2.5,
              selectionPointColor: '#ffffff',
              selectionPointWidth: 6,
              selectionPointOutlineColor: '#0e7490',
              selectionPointOutlineWidth: 2,
              midPointColor: '#ffffff',
              midPointWidth: 5,
              midPointOutlineColor: '#0e7490',
              midPointOutlineWidth: 2,
            },
          }),
        ],
      })
      drawRef.current = draw
      let ready = false

      const publish = (commit: boolean) => {
        if (!ready || disposed) return
        const snapshot = draw.getSnapshot()
        if (draw.getModeState() !== 'drawing') {
          const invalid = snapshot.flatMap((feature) => {
            const mode = feature.properties?.mode
            if (typeof mode !== 'string' || (mode !== 'polygon' && mode !== 'rectangle') || feature.id == null)
              return []
            const kept = featuresFromSnapshot([feature], metaMapRef.current, fallbackRef.current)
            return kept.length ? [] : [feature.id]
          })
          if (invalid.length) {
            draw.removeFeatures(invalid)
            return
          }
        }
        let next = featuresFromSnapshot(snapshot, metaMapRef.current, fallbackRef.current)
        if (commit && next.length > MAX_SPATIAL_FEATURES) {
          notify.warning(`一个园区最多 ${MAX_SPATIAL_FEATURES} 个空间要素`)
          draw.removeFeatures(next.slice(MAX_SPATIAL_FEATURES).map((f) => f.id))
          next = next.slice(0, MAX_SPATIAL_FEATURES)
        }
        const sig = spatialSceneSignature({ features: next })
        if (!commit && sig === publishedSigRef.current) return
        publishedSigRef.current = sig
        if (commit) {
          const base = committedSnapshotRef.current
          const baseSig = spatialSceneSignature({ features: base })
          committedSnapshotRef.current = next
          emitFeatures(next, baseSig !== sig, base)
        } else {
          emitFeatures(next, false)
        }
      }

      draw.on('change', () => {
        if (!ready) return
        window.clearTimeout(throttleTimer)
        throttleTimer = window.setTimeout(() => publish(false), 120)
      })
      draw.on('finish', () => {
        window.clearTimeout(throttleTimer)
        publish(true)
      })
      draw.on('select', (id) => emitSelect(String(id)))
      draw.on('deselect', () => emitSelect(null))

      draw.start()

      const initial = getInitialFeatures()
      committedSnapshotRef.current = [...initial]
      if (initial.length) {
        const loaded = draw.addFeatures(initial.map(toTerraDrawFeature))
        const remapped = initial.flatMap((f, idx) => {
          const row = loaded[idx]
          if (!row?.valid || row.id == null) return []
          return [{ ...f, id: String(row.id) }]
        })
        if (remapped.length < initial.length) {
          notify.warning(`有 ${initial.length - remapped.length} 个要素几何不符合绘制规范，已跳过载入`)
        }
        const idChanged = remapped.length === initial.length && remapped.some((f, idx) => f.id !== initial[idx]?.id)
        metaMapRef.current = new Map(remapped.map((f) => [f.id, f.properties]))
        publishedSigRef.current = spatialSceneSignature({ features: remapped })
        if (idChanged) {
          committedSnapshotRef.current = remapped
          emitFeatures(remapped, false)
        }
      }
      ready = true
      draw.setMode(getTool())
      fitCoords(map, spatialFeaturesCoords(initial))
    }

    const cancelReady = whenStyleReady(map, startDraw)

    return () => {
      disposed = true
      window.clearTimeout(throttleTimer)
      cancelReady()
      try {
        drawRef.current?.stop()
      } catch {
        // 地图已卸载时忽略 TerraDraw 停止异常
      }
      drawRef.current = null
      map.doubleClickZoom.enable()
    }
  }, [map])

  // 左侧修改要素属性后同步给 TerraDraw，同时更新稳定基线中的属性元数据
  const propsSig = features
    .map(
      (f) =>
        `${f.id}:${f.properties.name}:${f.properties.kind}:${f.properties.height}:${f.properties.baseHeight ?? 0}:${f.properties.color}`,
    )
    .join('|')
  // biome-ignore lint/correctness/useExhaustiveDependencies: 仅属性变动时刷新画布要素样式与基线属性
  useEffect(() => {
    const draw = drawRef.current
    const byId = new Map(features.map((f) => [f.id, f.properties]))
    committedSnapshotRef.current = committedSnapshotRef.current.map((f) => {
      const latest = byId.get(f.id)
      return latest ? { ...f, properties: latest } : f
    })
    if (!draw?.enabled) return
    for (const f of features) {
      try {
        draw.updateFeatureProperties(f.id, {
          name: f.properties.name,
          kind: f.properties.kind,
          color: f.properties.color,
        })
      } catch {
        // 新绘制未提交要素忽略
      }
    }
  }, [propsSig])

  useEffect(() => {
    const draw = drawRef.current
    if (!draw?.enabled || draw.getMode() === tool) return
    draw.setMode(tool)
  }, [tool])

  // 编辑态实时在每个多边形视觉中心叠加名称 + 面积标签 (不拦截指针事件)
  const labels = useMemo(
    () =>
      features.flatMap((f) => {
        const rings = featureRings(f)
        if (!rings.length) return []
        return [
          {
            feature: f,
            anchor: polygonVisualCenter(rings),
            area: formatArea(polygonAreaSqMeters(rings), true),
          },
        ]
      }),
    [features],
  )

  return labels.map(({ feature, anchor, area }) => {
    const pal = SPATIAL_PALETTE[feature.properties.color] ?? SPATIAL_PALETTE.cyan
    return (
      <MapMarker key={feature.id} position={anchor} interactive={false} zIndex={feature.id === selectedId ? 30 : 15}>
        <div
          className={`siot-spatial-label ${feature.id === selectedId ? 'is-selected' : ''}`}
          style={{ borderColor: pal.fill }}
        >
          <span className="truncate">{feature.properties.name}</span>
          <span className="siot-spatial-label__tag">
            {feature.properties.kind === 'building' ? `${feature.properties.height}m` : area}
          </span>
        </div>
      </MapMarker>
    )
  })
}

/** 把一组 [经度, 纬度] 坐标框进视野 */
export function fitCoords(map: MapInstance, coords: readonly LngLat[]) {
  map.resize()
  if (!coords.length) return
  const bounds = calcLngLatBounds(coords)
  if (!bounds) return
  const isSinglePoint =
    Math.abs(bounds.getEast() - bounds.getWest()) < 1e-6 && Math.abs(bounds.getNorth() - bounds.getSouth()) < 1e-6
  if (isSinglePoint) {
    const c = bounds.getCenter()
    map.jumpTo({ center: [c.lng, c.lat], zoom: 17 })
    return
  }
  map.fitBounds(bounds, { padding: 48, maxZoom: 19, pitch: map.getPitch(), bearing: map.getBearing(), duration: 0 })
}

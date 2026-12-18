import {
  clampSpatialBaseHeight,
  clampSpatialHeight,
  closeRing,
  defaultSpatialProps,
  featureRings,
  type LngLat,
  openRing,
  SPATIAL_KIND_LABEL,
  type SpatialColorKey,
  type SpatialFeature,
  type SpatialFeatureProperties,
  type SpatialKind,
} from '@shared/map'
import type { GeoJSONStoreFeatures } from 'terra-draw'
import { isValidLngLat } from '@/lib/tianditu'

export type { LngLat }

export type FeatureMeta = SpatialFeatureProperties

export interface DrawFeature {
  id?: string | number
  properties?: Record<string, unknown> | null
  geometry: { type: string; coordinates: unknown }
}

const AREA_MODES = new Set(['polygon', 'rectangle'])

export const KIND_LABEL = SPATIAL_KIND_LABEL

export function defaultMeta(kind: SpatialKind): Pick<FeatureMeta, 'height' | 'baseHeight' | 'color'> {
  const p = defaultSpatialProps(kind)
  return { height: p.height, baseHeight: p.baseHeight ?? 0, color: p.color }
}

/** 生成互不重复的默认名称：围栏 1 / 建筑 1 / 分区 1 */
export function freshName(kind: SpatialKind, taken: Set<string>): string {
  const base = kind === 'building' ? '建筑' : kind === 'area' ? '分区' : '围栏'
  let n = 1
  while (taken.has(`${base} ${n}`)) n += 1
  const name = `${base} ${n}`
  taken.add(name)
  return name
}

/** 保存前补齐空白名称、统一闭合环与合法高度 */
export function normalizeFeatures(features: readonly SpatialFeature[]): SpatialFeature[] {
  const taken = new Set<string>()
  for (const f of features) if (f.properties.name.trim()) taken.add(f.properties.name.trim())
  return features.map((f) => {
    const kind = f.properties.kind
    const trimmed = f.properties.name.trim()
    const height = clampSpatialHeight(kind, f.properties.height)
    const baseHeight = clampSpatialBaseHeight(kind, height, f.properties.baseHeight)
    const rings = featureRings(f).map(closeRing)
    return {
      type: 'Feature',
      id: f.id,
      geometry: {
        type: 'Polygon',
        coordinates: rings.length ? rings : f.geometry.coordinates,
      },
      properties: {
        name: trimmed || freshName(kind, taken),
        kind,
        height,
        ...(baseHeight > 0 ? { baseHeight } : {}),
        color: f.properties.color,
      },
    }
  })
}

/**
 * Terra Draw 快照里的多边形 / 矩形转成标准 SpatialFeature[]。
 * 注意：此处不做静默截断，以便编辑器层触发上限提示并清理超出画布的要素。
 */
export function featuresFromSnapshot(
  features: readonly DrawFeature[],
  meta: ReadonlyMap<string, FeatureMeta>,
  fallback: Pick<FeatureMeta, 'kind' | 'height' | 'baseHeight' | 'color'>,
): SpatialFeature[] {
  const taken = new Set<string>()
  for (const m of meta.values()) if (m.name.trim()) taken.add(m.name.trim())
  const out: SpatialFeature[] = []
  for (const feature of features) {
    const mode = feature.properties?.mode
    if (typeof mode !== 'string' || !AREA_MODES.has(mode)) continue
    if (feature.geometry.type !== 'Polygon' || !Array.isArray(feature.geometry.coordinates)) continue
    const closedRings: LngLat[][] = []
    for (const rawRing of feature.geometry.coordinates) {
      const open = openRing(rawRing)
      if (!open) continue
      closedRings.push(closeRing(open))
    }
    if (!closedRings.length || feature.id == null) continue
    const id = String(feature.id)
    const known = meta.get(id)
    const kind = known?.kind ?? fallback.kind
    const name = known?.name.trim() || freshName(kind, taken)
    taken.add(name)
    const height = clampSpatialHeight(kind, known?.height ?? fallback.height)
    const baseHeight = clampSpatialBaseHeight(kind, height, known?.baseHeight ?? fallback.baseHeight)
    out.push({
      type: 'Feature',
      id,
      geometry: { type: 'Polygon', coordinates: closedRings },
      properties: {
        name,
        kind,
        height,
        ...(baseHeight > 0 ? { baseHeight } : {}),
        color: known?.color ?? fallback.color,
      },
    })
  }
  return out
}

/** 载入 Terra Draw 时写入标准 Polygon Feature，附带 kind / color 供动态着色 */
export function toTerraDrawFeature(feature: SpatialFeature): GeoJSONStoreFeatures {
  const rings = featureRings(feature).map(closeRing)
  return {
    type: 'Feature',
    id: feature.id,
    properties: {
      mode: 'polygon',
      name: feature.properties.name,
      kind: feature.properties.kind,
      color: feature.properties.color,
    },
    geometry: { type: 'Polygon', coordinates: rings },
  }
}

export function lngLatOf(d: { longitude: number | null; latitude: number | null }): LngLat | null {
  if (d.longitude == null || d.latitude == null || !isValidLngLat(d.longitude, d.latitude)) return null
  return [d.longitude, d.latitude]
}

export function sameLngLat(a: LngLat | null, b: LngLat | null) {
  if (a == null || b == null) return a === b
  return Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
}

export interface DeviceLocationChange {
  deviceSn: string
  longitude: number | null
  latitude: number | null
}

/** 相对原始坐标有改动的设备 (同时支持设置新坐标与传 null 清除定位) */
export function changedDeviceLocations(
  originals: ReadonlyMap<string, LngLat | null>,
  drafts: ReadonlyMap<string, LngLat | null>,
): DeviceLocationChange[] {
  const changes: DeviceLocationChange[] = []
  for (const [deviceSn, draft] of drafts) {
    const orig = originals.get(deviceSn) ?? null
    if (sameLngLat(orig, draft)) continue
    changes.push({
      deviceSn,
      longitude: draft ? draft[0] : null,
      latitude: draft ? draft[1] : null,
    })
  }
  return changes
}

export type { SpatialColorKey, SpatialFeature, SpatialKind }

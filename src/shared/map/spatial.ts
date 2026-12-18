import type { Schemas } from '@/api/client'
import { isValidLngLat } from '@/lib/tianditu'
import { closeRing, openRing, pointInPolygon, roundCoord } from './geometry'
import type { LngLat } from './types'

/** 单个园区最多空间要素数 (与后端 entity.MaxSpatialFeatures 一致) */
export const MAX_SPATIAL_FEATURES = 60
/** 单个多边形最多环数 (与后端 entity.MaxSpatialRingsPerPolygon 一致) */
export const MAX_SPATIAL_RINGS_PER_POLYGON = 16
/** 单个多边形最多顶点数 (与后端 entity.MaxSpatialPolygonVertices 一致) */
export const MAX_SPATIAL_POLYGON_VERTICES = 500

/** fence: 空心立体光墙；building: 实心 3D 建筑体块；area: 纯地面分区/地块 */
export type SpatialKind = Schemas['SpatialFeatureProperties']['kind']
export type SpatialColorKey = Schemas['SpatialFeatureProperties']['color']
export type SpatialCamera = Schemas['SpatialCamera']
export type SpatialOverlay = Schemas['SpatialOverlay']
export type SpatialFeatureProperties = Schemas['SpatialFeatureProperties']
export type SpatialFeature = Schemas['SpatialFeature']
export type SiteSpatial = Schemas['DtoSiteSpatial']
export type SiteSpatialUpdate = Schemas['DtoSiteSpatialUpdate']

export interface SpatialScene {
  camera?: SpatialCamera
  overlay?: SpatialOverlay
  features: SpatialFeature[]
}

export const SPATIAL_PALETTE: Record<SpatialColorKey, { label: string; fill: string; line: string; soft: string }> = {
  cyan: { label: '青色', fill: '#06b6d4', line: '#22d3ee', soft: 'rgba(6, 182, 212, 0.22)' },
  emerald: { label: '翠绿', fill: '#10b981', line: '#34d399', soft: 'rgba(16, 185, 129, 0.22)' },
  amber: { label: '琥珀', fill: '#f59e0b', line: '#fbbf24', soft: 'rgba(245, 158, 11, 0.22)' },
  violet: { label: '蓝紫', fill: '#6366f1', line: '#818cf8', soft: 'rgba(99, 102, 241, 0.22)' },
  slate: { label: '岩灰', fill: '#64748b', line: '#94a3b8', soft: 'rgba(100, 116, 139, 0.26)' },
}

export const SPATIAL_ALARM_PALETTE = {
  fill: '#ef4444',
  line: '#f87171',
}

export const SPATIAL_COLORS = Object.keys(SPATIAL_PALETTE) as SpatialColorKey[]

export const SPATIAL_KIND_LABEL: Record<SpatialKind, string> = {
  fence: '电子围栏',
  building: '立体建筑',
  area: '地面分区',
}

export const DEFAULT_FENCE_HEIGHT = 5
export const DEFAULT_BUILDING_HEIGHT = 12

export function round1(v: number): number {
  return Math.round(v * 10) / 10
}

export function defaultSpatialProps(
  kind: SpatialKind,
): Pick<SpatialFeatureProperties, 'kind' | 'height' | 'baseHeight' | 'color'> {
  if (kind === 'building') return { kind, height: DEFAULT_BUILDING_HEIGHT, baseHeight: 0, color: 'slate' }
  if (kind === 'area') return { kind, height: 0, baseHeight: 0, color: 'emerald' }
  return { kind, height: DEFAULT_FENCE_HEIGHT, baseHeight: 0, color: 'cyan' }
}

export function clampSpatialHeight(kind: SpatialKind, raw: unknown): number {
  if (kind === 'area') return 0
  const fallback = kind === 'building' ? DEFAULT_BUILDING_HEIGHT : DEFAULT_FENCE_HEIGHT
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
  const min = kind === 'building' ? 2 : 1
  const max = kind === 'building' ? 150 : 30
  return round1(Math.min(max, Math.max(min, raw)))
}

/** 先按 0.1m 舍入再校验 baseHeight < height，与后端完全对齐 */
export function clampSpatialBaseHeight(kind: SpatialKind, height: number, rawBase: unknown): number {
  if (kind !== 'building' || typeof rawBase !== 'number' || !Number.isFinite(rawBase)) return 0
  const rounded = round1(rawBase)
  return rounded >= 0 && rounded < round1(height) ? rounded : 0
}

export function parseSpatialKind(raw: unknown): SpatialKind {
  if (raw === 'building' || raw === 'area' || raw === 'fence') return raw
  return 'fence'
}

export function parseSpatialColor(raw: unknown, kind: SpatialKind): SpatialColorKey {
  if (typeof raw === 'string' && raw in SPATIAL_PALETTE) return raw as SpatialColorKey
  return defaultSpatialProps(kind).color
}

/** 提取要素外环顶点 (转换 OpenAPI number[][] 为强类型 LngLat[][]) */
export function featureRings(feature: SpatialFeature): LngLat[][] {
  const coords = feature.geometry?.coordinates ?? []
  const rings: LngLat[][] = []
  for (const r of coords) {
    if (!Array.isArray(r)) continue
    const ring: LngLat[] = []
    for (const pt of r) {
      if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        ring.push([pt[0], pt[1]])
      }
    }
    if (ring.length >= 3) rings.push(ring)
  }
  return rings
}

/** 收集一组空间要素的全部顶点，用于 fitBounds */
export function spatialFeaturesCoords(features: readonly SpatialFeature[]): LngLat[] {
  const out: LngLat[] = []
  for (const f of features) {
    for (const ring of featureRings(f)) {
      for (const pt of ring) out.push(pt)
    }
  }
  return out
}

/** 生成场景规范化签名，用于脏检查与 GeoJSON Source 缓存 */
export function spatialSceneSignature(scene: {
  camera?: SpatialCamera
  overlay?: SpatialOverlay
  features: readonly SpatialFeature[]
}): string {
  return JSON.stringify({
    camera: scene.camera
      ? {
          center: [roundCoord(scene.camera.center[0] ?? 0), roundCoord(scene.camera.center[1] ?? 0)],
          zoom: round1(scene.camera.zoom),
          pitch: round1(scene.camera.pitch),
          bearing: round1(scene.camera.bearing),
        }
      : null,
    overlay: scene.overlay ?? null,
    features: scene.features.map((f) => ({
      id: f.id,
      p: {
        name: f.properties.name.trim(),
        kind: f.properties.kind,
        height: f.properties.height,
        baseHeight: f.properties.baseHeight ?? 0,
        color: f.properties.color,
      },
      c: f.geometry.coordinates,
    })),
  })
}

export interface SpatialZoneDeviceSummary<T extends { id: string; online: boolean; alarms: number }> {
  feature: SpatialFeature
  devices: T[]
  total: number
  online: number
  offline: number
  alarmDevices: number
  alarmCount: number
}

/** 纯前端点面联动：计算每个空间要素内部的设备数、在线数、告警数 */
export function computeZoneDeviceStats<
  T extends { id: string; online: boolean; alarms: number; longitude: number; latitude: number },
>(features: readonly SpatialFeature[], devices: readonly T[]): Map<string, SpatialZoneDeviceSummary<T>> {
  const result = new Map<string, SpatialZoneDeviceSummary<T>>()
  for (const feature of features) {
    const rings = featureRings(feature)
    const inside: T[] = []
    let online = 0
    let alarmDevices = 0
    let alarmCount = 0
    if (rings.length > 0) {
      for (const dev of devices) {
        if (pointInPolygon([dev.longitude, dev.latitude], rings)) {
          inside.push(dev)
          if (dev.online) online += 1
          if (dev.alarms > 0) {
            alarmDevices += 1
            alarmCount += dev.alarms
          }
        }
      }
    }
    result.set(feature.id, {
      feature,
      devices: inside,
      total: inside.length,
      online,
      offline: inside.length - online,
      alarmDevices,
      alarmCount,
    })
  }
  return result
}

/** 导出标准 GeoJSON FeatureCollection 字符串 (可在 QGIS / 奥维 / 本系统直接导入导出) */
export function exportSpatialGeoJson(scene: SpatialScene): string {
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      ...(scene.camera ? { camera: scene.camera } : {}),
      features: scene.features.map((f) => ({
        type: 'Feature',
        id: f.id,
        geometry: f.geometry,
        properties: {
          name: f.properties.name,
          kind: f.properties.kind,
          height: f.properties.height,
          ...(f.properties.baseHeight ? { baseHeight: f.properties.baseHeight } : {}),
          color: f.properties.color,
        },
      })),
    },
    null,
    2,
  )
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function hasDistinctVertices(ring: readonly LngLat[]): boolean {
  const uniq = new Set<string>()
  for (const [lng, lat] of ring) {
    uniq.add(`${lng},${lat}`)
    if (uniq.size >= 3) return true
  }
  return false
}

/**
 * 解析导入的 GeoJSON 文本 (支持 FeatureCollection / Feature / Polygon / MultiPolygon)：
 * - MultiPolygon 自动拆分为多个 Polygon 要素
 * - 与后端契约完全对齐：校验 camera.center 合法性、单多边形最多 16 环 / 500 顶点、至少 3 个互异顶点、总量上限 60
 */
export function parseImportedGeoJson(
  rawText: string,
  existingIds: ReadonlySet<string>,
  existingNames: ReadonlySet<string>,
): { features: SpatialFeature[]; camera?: SpatialCamera; skipped: number; truncated: number } {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('JSON 格式无效，请检查文件内容')
  }
  if (!isRecord(parsed)) throw new Error('GeoJSON 根节点必须是对象')

  let rawFeatures: unknown[] = []
  let camera: SpatialCamera | undefined
  if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    rawFeatures = parsed.features
    if (isRecord(parsed.camera) && Array.isArray(parsed.camera.center) && parsed.camera.center.length >= 2) {
      const [lng, lat] = parsed.camera.center
      const zoom = Number(parsed.camera.zoom)
      const pitch = Number(parsed.camera.pitch)
      const bearing = Number(parsed.camera.bearing)
      if (isValidLngLat(lng, lat) && Number.isFinite(zoom) && Number.isFinite(pitch) && Number.isFinite(bearing)) {
        camera = {
          center: [roundCoord(lng), roundCoord(lat)],
          zoom: round1(Math.min(22, Math.max(0, zoom))),
          pitch: round1(Math.min(65, Math.max(0, pitch))),
          bearing: round1(Math.min(180, Math.max(-180, bearing))),
        }
      }
    }
  } else if (parsed.type === 'Feature') {
    rawFeatures = [parsed]
  } else if (Array.isArray(parsed.features)) {
    rawFeatures = parsed.features
  } else {
    throw new Error('仅支持标准 GeoJSON FeatureCollection 或 Feature')
  }

  const usedIds = new Set(existingIds)
  const usedNames = new Set(existingNames)
  const features: SpatialFeature[] = []
  let skipped = 0
  let truncated = 0
  const maxAdd = Math.max(0, MAX_SPATIAL_FEATURES - existingIds.size)

  const genId = () => {
    let candidate = generateUuid()
    while (usedIds.has(candidate)) {
      candidate = generateUuid()
    }
    usedIds.add(candidate)
    return candidate
  }

  const genName = (kind: SpatialKind, base?: string) => {
    const trimmed = base?.trim()
    if (trimmed) {
      const clipped = Array.from(trimmed).slice(0, 40).join('')
      if (!usedNames.has(clipped)) {
        usedNames.add(clipped)
        return clipped
      }
      let n = 2
      while (usedNames.has(`${clipped} ${n}`)) n += 1
      const next = Array.from(`${clipped} ${n}`).slice(0, 40).join('')
      usedNames.add(next)
      return next
    }
    const prefix = kind === 'building' ? '建筑' : kind === 'area' ? '分区' : '围栏'
    let n = 1
    while (usedNames.has(`${prefix} ${n}`)) n += 1
    const next = `${prefix} ${n}`
    usedNames.add(next)
    return next
  }

  const pushPolygon = (rawCoords: unknown, props: Record<string, unknown>, rawId: unknown) => {
    if (!Array.isArray(rawCoords) || rawCoords.length === 0 || rawCoords.length > MAX_SPATIAL_RINGS_PER_POLYGON) {
      skipped += 1
      return
    }
    const closedRings: LngLat[][] = []
    let totalVertices = 0
    for (const r of rawCoords) {
      if (!Array.isArray(r) || r.length > MAX_SPATIAL_POLYGON_VERTICES + 1) {
        skipped += 1
        return
      }
      const open = openRing(r)
      if (!open || !hasDistinctVertices(open)) {
        skipped += 1
        return
      }
      totalVertices += open.length
      if (totalVertices > MAX_SPATIAL_POLYGON_VERTICES) {
        skipped += 1
        return
      }
      closedRings.push(closeRing(open))
    }
    if (features.length >= maxAdd) {
      truncated += 1
      return
    }
    const kind = parseSpatialKind(props.kind)
    const color = parseSpatialColor(props.color, kind)
    const height = clampSpatialHeight(kind, props.height)
    const baseHeight = clampSpatialBaseHeight(kind, height, props.baseHeight)
    const rawName = typeof props.name === 'string' ? props.name : typeof props.title === 'string' ? props.title : ''
    let id = typeof rawId === 'string' && rawId.trim() && rawId.trim().length <= 64 ? rawId.trim() : ''
    if (!id || usedIds.has(id)) {
      id = genId()
    } else {
      usedIds.add(id)
    }
    features.push({
      type: 'Feature',
      id,
      geometry: { type: 'Polygon', coordinates: closedRings },
      properties: {
        name: genName(kind, rawName),
        kind,
        height,
        ...(baseHeight > 0 ? { baseHeight } : {}),
        color,
      },
    })
  }

  for (const item of rawFeatures) {
    if (!isRecord(item) || !isRecord(item.geometry)) {
      skipped += 1
      continue
    }
    const props = isRecord(item.properties) ? item.properties : {}
    if (item.geometry.type === 'Polygon') {
      pushPolygon(item.geometry.coordinates, props, item.id)
    } else if (item.geometry.type === 'MultiPolygon' && Array.isArray(item.geometry.coordinates)) {
      for (const poly of item.geometry.coordinates) {
        pushPolygon(poly, props, undefined)
      }
    } else {
      skipped += 1
    }
  }

  return { features, camera, skipped, truncated }
}

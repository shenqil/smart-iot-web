import { LngLatBounds } from 'maplibre-gl'
import { isValidLngLat } from '@/lib/tianditu'
import type { LngLat } from './types'

export interface GeoJsonPolygon {
  type: 'Polygon'
  coordinates: LngLat[][]
}

const METERS_PER_DEG_LAT = 110_540
const METERS_PER_DEG_LNG_EQUATOR = 111_320
const SQRT2 = Math.SQRT2

/** 坐标统一保留 6 位小数 (约 11cm 精度，与后端一致) */
export function roundCoord(v: number): number {
  return Math.round(v * 1e6) / 1e6
}

/** 去掉闭合尾点，保留至少 3 个合法 [经度, 纬度] 顶点 */
export function openRing(points: unknown): LngLat[] | null {
  if (!Array.isArray(points)) return null
  const ring: LngLat[] = []
  for (const item of points) {
    if (!Array.isArray(item) || item.length < 2) return null
    const lng = item[0]
    const lat = item[1]
    if (!isValidLngLat(lng, lat)) return null
    ring.push([roundCoord(lng), roundCoord(lat)])
  }
  if (ring.length >= 2) {
    const first = ring[0]
    const last = ring[ring.length - 1]
    if (first[0] === last[0] && first[1] === last[1]) ring.pop()
  }
  return ring.length >= 3 ? ring : null
}

/** 首尾闭合多边形顶点环 ([经度, 纬度]) */
export function closeRing(ring: readonly LngLat[]): LngLat[] {
  if (!ring.length) return []
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] === last[0] && first[1] === last[1]) return ring.map(([x, y]) => [x, y])
  return [...ring.map(([x, y]): LngLat => [x, y]), [first[0], first[1]]]
}

/** 计算 [经度, 纬度] 坐标集合的包围盒 */
export function calcLngLatBounds(coords: readonly LngLat[]): LngLatBounds | null {
  if (!coords.length) return null
  const first = coords[0]
  const bounds = new LngLatBounds(first, first)
  for (let i = 1; i < coords.length; i++) {
    bounds.extend(coords[i])
  }
  return bounds
}

/** 计算多边形面积加权质心，返回 [经度, 纬度] (退化共线时回退为顶点均值) */
export function polygonCentroid(ring: readonly LngLat[]): LngLat {
  const open = stripClosing(ring)
  if (!open.length) return [0, 0]
  let twiceArea = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < open.length; i++) {
    const [x0, y0] = open[i]
    const [x1, y1] = open[(i + 1) % open.length]
    const cross = x0 * y1 - x1 * y0
    twiceArea += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  if (Math.abs(twiceArea) < 1e-11) {
    const sum = open.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0])
    return [sum[0] / open.length, sum[1] / open.length]
  }
  const factor = 1 / (3 * twiceArea)
  return [cx * factor, cy * factor]
}

function stripClosing(ring: readonly LngLat[]): readonly LngLat[] {
  if (ring.length >= 2) {
    const a = ring[0]
    const b = ring[ring.length - 1]
    if (a[0] === b[0] && a[1] === b[1]) return ring.slice(0, -1)
  }
  return ring
}

function signedArea2D(pts: readonly [number, number][]): number {
  let twice = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    twice += x0 * y1 - x1 * y0
  }
  return twice / 2
}

function pointInRing2D(x: number, y: number, ring: readonly [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

function pointToSegDistSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  let x = ax
  let y = ay
  let dx = bx - x
  let dy = by - y
  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy)
    if (t > 1) {
      x = bx
      y = by
    } else if (t > 0) {
      x += dx * t
      y += dy * t
    }
  }
  dx = px - x
  dy = py - y
  return dx * dx + dy * dy
}

function pointToPolygonSignedDist(x: number, y: number, rings: readonly (readonly [number, number][])[]): number {
  let inside = false
  let minDistSq = Number.POSITIVE_INFINITY
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]
      const b = ring[j]
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        inside = !inside
      }
      const d = pointToSegDistSq(x, y, a[0], a[1], b[0], b[1])
      if (d < minDistSq) minDistSq = d
    }
  }
  if (!Number.isFinite(minDistSq)) return 0
  return (inside ? 1 : -1) * Math.sqrt(minDistSq)
}

/** 射线法判定点是否在 GeoJSON Polygon 内部 (支持带洞多边形) */
export function pointInPolygon(point: LngLat, rings: readonly (readonly LngLat[])[]): boolean {
  if (!rings.length) return false
  const outer = stripClosing(rings[0])
  if (outer.length < 3) return false
  if (!pointInRing2D(point[0], point[1], outer)) return false
  for (let i = 1; i < rings.length; i++) {
    const hole = stripClosing(rings[i])
    if (hole.length >= 3 && pointInRing2D(point[0], point[1], hole)) return false
  }
  return true
}

/**
 * 轻量 Pole of Inaccessibility (polylabel 算法) 计算多边形视觉中心：
 * - 即使对 L 形、U 形、凹多边形或带洞多边形，标签锚点也始终落在多边形内部最宽敞的位置
 */
export function polygonVisualCenter(rings: readonly (readonly LngLat[])[]): LngLat {
  const outerRaw = rings[0] ? stripClosing(rings[0]) : []
  if (outerRaw.length < 3) return outerRaw[0] ?? [0, 0]

  let minLng = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY
  for (const [lng, lat] of outerRaw) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }

  const lat0 = (minLat + maxLat) / 2
  const mPerLng = Math.max(1, METERS_PER_DEG_LNG_EQUATOR * Math.cos((lat0 * Math.PI) / 180))
  const mPerLat = METERS_PER_DEG_LAT

  const projRings: [number, number][][] = rings
    .map((r) =>
      stripClosing(r).map(([lng, lat]): [number, number] => [(lng - minLng) * mPerLng, (lat - minLat) * mPerLat]),
    )
    .filter((r) => r.length >= 3)

  if (!projRings.length) return polygonCentroid(outerRaw)

  const width = (maxLng - minLng) * mPerLng
  const height = (maxLat - minLat) * mPerLat
  const minDim = Math.min(width, height)
  if (minDim < 1e-4) return [minLng, minLat]

  // 限制长边初始最多分 32 格，防止极狭长或近水平多边形初始网格爆炸导致页面冻结
  const cellSize = Math.max(minDim, Math.max(width, height) / 32)
  const precision = Math.max(0.5, minDim * 0.015)

  interface Cell {
    x: number
    y: number
    h: number
    d: number
    max: number
  }
  const makeCell = (x: number, y: number, h: number): Cell => {
    const d = pointToPolygonSignedDist(x, y, projRings)
    return { x, y, h, d, max: d + h * SQRT2 }
  }

  // 初始候选：外环质心与外接矩形中心取最优
  const [cLng, cLat] = polygonCentroid(outerRaw)
  let best = makeCell((cLng - minLng) * mPerLng, (cLat - minLat) * mPerLat, 0)
  const bboxCell = makeCell(width / 2, height / 2, 0)
  if (bboxCell.d > best.d) best = bboxCell

  const queue: Cell[] = []
  const h0 = cellSize / 2
  for (let x = 0; x < width; x += cellSize) {
    for (let y = 0; y < height; y += cellSize) {
      queue.push(makeCell(x + h0, y + h0, h0))
    }
  }

  let iter = 0
  while (queue.length > 0 && iter < 256) {
    iter += 1
    // 取潜在上限 max 最大的 cell
    let bestIdx = 0
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].max > queue[bestIdx].max) bestIdx = i
    }
    const cell = queue[bestIdx]
    queue[bestIdx] = queue[queue.length - 1]
    queue.pop()

    if (cell.d > best.d) best = cell
    if (cell.max - best.d <= precision) continue

    const h = cell.h / 2
    queue.push(
      makeCell(cell.x - h, cell.y - h, h),
      makeCell(cell.x + h, cell.y - h, h),
      makeCell(cell.x - h, cell.y + h, h),
      makeCell(cell.x + h, cell.y + h, h),
    )
  }

  return [roundCoord(minLng + best.x / mPerLng), roundCoord(minLat + best.y / mPerLat)]
}

/** 计算多边形地表投影面积 (平方米，自动扣减内洞) */
export function polygonAreaSqMeters(rings: readonly (readonly LngLat[])[]): number {
  const outer = rings[0] ? stripClosing(rings[0]) : []
  if (outer.length < 3) return 0
  const [lng0, lat0] = outer[0]
  const mPerLng = Math.max(1, METERS_PER_DEG_LNG_EQUATOR * Math.cos((lat0 * Math.PI) / 180))
  const mPerLat = METERS_PER_DEG_LAT

  const ringArea = (ring: readonly LngLat[]) => {
    const pts = stripClosing(ring).map(([lng, lat]): [number, number] => [
      (lng - lng0) * mPerLng,
      (lat - lat0) * mPerLat,
    ])
    return Math.abs(signedArea2D(pts))
  }

  let area = ringArea(outer)
  for (let i = 1; i < rings.length; i++) {
    area -= ringArea(rings[i])
  }
  return Math.max(0, area)
}

/** 格式化面积文本：同时兼顾工业平方米与智慧农业亩数 (1 亩 ≈ 666.6667 m²) */
export function formatArea(sqMeters: number, compact = false): string {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return '0 m²'
  const mu = sqMeters / (2000 / 3)
  if (compact) {
    if (sqMeters >= 1000) return `${mu >= 100 ? Math.round(mu) : Number(mu.toFixed(1))}亩`
    return `${Math.round(sqMeters)}m²`
  }
  const m2Text =
    sqMeters >= 10_000 ? `${(sqMeters / 10_000).toFixed(2)} 万m²` : `${Math.round(sqMeters).toLocaleString()} m²`
  const muText = mu >= 100 ? `${Math.round(mu)} 亩` : `${mu.toFixed(2)} 亩`
  return sqMeters >= 200 ? `${m2Text} (${muText})` : m2Text
}

function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): boolean {
  const ccw = (p1: [number, number], p2: [number, number], p3: [number, number]) =>
    (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0])
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d)
}

function ringSelfIntersects(pts: readonly [number, number][]): boolean {
  const n = pts.length
  if (n < 4) return false
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (segmentsIntersect(a, b, pts[j], pts[(j + 1) % n])) return true
    }
  }
  return false
}

/**
 * 沿多边形边界生成一体无缝的空心立体围栏墙带几何 (带内洞的单个 GeoJSON Polygon)：
 * - 相比拼接 N 个独立四边形的 MultiPolygon，彻底消除半透明光墙转角处的内部竖缝与 Z-fighting
 * - 极窄/自交边界自动递减墙厚保护，确保 WebGL 三角剖分始终合法
 */
export function buildFenceWallGeometry(ring: readonly LngLat[], thicknessMeters?: number): GeoJsonPolygon | null {
  const raw = stripClosing(ring)
  if (raw.length < 3) return null

  const [lng0, lat0] = raw[0]
  const mPerLng = Math.max(1, METERS_PER_DEG_LNG_EQUATOR * Math.cos((lat0 * Math.PI) / 180))
  const mPerLat = METERS_PER_DEG_LAT

  // 投影到局部米制平面并剔除相邻重复点
  const pts: [number, number][] = []
  for (const [lng, lat] of raw) {
    const x = (lng - lng0) * mPerLng
    const y = (lat - lat0) * mPerLat
    const prev = pts[pts.length - 1]
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) > 0.02) {
      pts.push([x, y])
    }
  }
  if (pts.length >= 2) {
    const first = pts[0]
    const last = pts[pts.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.02) pts.pop()
  }
  const n = pts.length
  if (n < 3) return null

  const area = signedArea2D(pts)
  if (Math.abs(area) < 1e-4) return null
  // 统一为逆时针 (CCW)，此时每条边 (a -> b) 的外法线在右侧 (dy/len, -dx/len)
  if (area < 0) pts.reverse()

  const outNorms: [number, number][] = []
  const lens: number[] = []
  let perimeter = 0
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.max(0.02, Math.hypot(dx, dy))
    lens.push(len)
    outNorms.push([dy / len, -dx / len])
    perimeter += len
  }

  const baseHalfT =
    thicknessMeters != null ? Math.max(0.15, thicknessMeters / 2) : Math.min(1.1, Math.max(0.25, perimeter * 0.0035))

  const buildRings = (halfT: number) => {
    const outer: [number, number][] = []
    const inner: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n
      const n0 = outNorms[prev]
      const n1 = outNorms[i]
      const bx = n0[0] + n1[0]
      const by = n0[1] + n1[1]
      const bLen = Math.hypot(bx, by)
      const maxSafe = 0.32 * Math.min(lens[prev], lens[i])
      let ox: number
      let oy: number
      if (bLen < 1e-4) {
        const d = Math.min(halfT, maxSafe)
        ox = n1[0] * d
        oy = n1[1] * d
      } else {
        const ux = bx / bLen
        const uy = by / bLen
        const cosHalf = Math.abs(ux * n1[0] + uy * n1[1])
        const miterScale = Math.min(2.0, 1 / Math.max(0.5, cosHalf))
        const d = Math.min(halfT * miterScale, maxSafe)
        ox = ux * d
        oy = uy * d
      }
      outer.push([pts[i][0] + ox, pts[i][1] + oy])
      inner.push([pts[i][0] - ox, pts[i][1] - oy])
    }
    return { outer, inner }
  }

  const toLngLatRing = (src: readonly [number, number][]): LngLat[] =>
    closeRing(src.map(([x, y]): LngLat => [roundCoord(lng0 + x / mPerLng), roundCoord(lat0 + y / mPerLat)]))

  // 逐级尝试缩窄半厚，确保内洞多边形为正面积且无自交
  for (let scale = 1; scale >= 0.125; scale *= 0.5) {
    const { outer, inner } = buildRings(baseHalfT * scale)
    const innerArea = signedArea2D(inner)
    if (innerArea > 0.05 && !ringSelfIntersects(inner) && !ringSelfIntersects(outer)) {
      // RFC 7946：外环逆时针，内洞顺时针
      return {
        type: 'Polygon',
        coordinates: [toLngLatRing(outer), toLngLatRing([...inner].reverse())],
      }
    }
  }

  // 极端狭小退化图形安全降级为外环实心体，避免非法带洞三角剖分
  const { outer } = buildRings(baseHalfT * 0.25)
  return {
    type: 'Polygon',
    coordinates: [toLngLatRing(outer)],
  }
}

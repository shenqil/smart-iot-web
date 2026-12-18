import type { Map as MapLibreMap } from 'maplibre-gl'
import { isValidLngLat } from '@/lib/tianditu'

/** 全站统一地理坐标：[经度, 纬度] (WGS84 / CGCS2000，与 GeoJSON 及 MapLibre 原生一致) */
export type LngLat = [lng: number, lat: number]

export type BaseLayerKind = 'vec' | 'img'

export type MapInstance = MapLibreMap

export interface FitPadding {
  top: number
  right: number
  bottom: number
  left: number
}

/** 中国大致中心 [经度, 纬度] */
export const CHINA_CENTER: LngLat = [105.0, 35.0]

/** 全局最大无级缩放层级 */
export const MAX_MAP_ZOOM = 22

/** 2.5D 立体模式默认俯仰倾角 (处于 45°~60° 区间) */
export const DEFAULT_25D_PITCH = 52

/** 业务叠加图层锚点 ID */
export const OVERLAY_ANCHOR_LAYER = 'siot-anchor-before-overlay'

/** 从含 longitude / latitude 字段的对象提取合法 LngLat */
export function toLngLat(r: { longitude?: number | null; latitude?: number | null } | null | undefined): LngLat | null {
  if (!r || r.longitude == null || r.latitude == null || !isValidLngLat(r.longitude, r.latitude)) return null
  return [r.longitude, r.latitude]
}

/** 将表单 LngLat 展开为接口请求字段 */
export function fromLngLat(v: LngLat | null | undefined): {
  longitude: number | undefined
  latitude: number | undefined
} {
  return v ? { longitude: v[0], latitude: v[1] } : { longitude: undefined, latitude: undefined }
}

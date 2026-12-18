import { create } from 'zustand'
import { useSession } from './session'

/**
 * 前端系统配置 (后端 sys_configs 表 key = "frontend"，平台管理 › 系统配置 维护)。
 * 新结构统一收口在 map 下：
 * {
 *   "map": {
 *     "tiandituKey": "",
 *     "defaultLayer": "img",
 *     "maxZoom": 22,
 *     "imagery": { "tiles": [], "maxZoom": 20, "labelTiles": [] },
 *     "vector":  { "tiles": [], "maxZoom": 18, "labelTiles": [] }
 *   }
 * }
 */
export interface MapTileLayerConfig {
  /** 自定义瓦片 XYZ/WMTS 模板列表 (支持 {z}/{x}/{y}) */
  tiles?: string[]
  /** 瓦片原生最高缩放层级 (10~22) */
  maxZoom?: number
  /** 可选自定义文字注记叠加瓦片模板列表 */
  labelTiles?: string[]
}

export interface FrontendMapConfig {
  /** 天地图浏览器端 Key (未配置自定义瓦片源时自动回退天地图 8 子域名 WMTS) */
  tiandituKey: string
  /** 默认底图类型 */
  defaultLayer: 'img' | 'vec'
  /** 地图全局最高缩放层级 (含超分放大，默认 22) */
  maxZoom: number
  /** 可选自定义卫星影像瓦片源 */
  imagery?: MapTileLayerConfig
  /** 可选自定义矢量底图瓦片源 */
  vector?: MapTileLayerConfig
}

export interface FrontendConfig {
  map: FrontendMapConfig
}

/** 前端系统配置的 key (与后端 entity.SysConfigKeyFrontend 一致) */
export const FRONTEND_CONFIG_KEY = 'frontend'

export const DEFAULT_FRONTEND_MAP_CONFIG: FrontendMapConfig = {
  tiandituKey: '',
  defaultLayer: 'img',
  maxZoom: 22,
}

export const DEFAULT_FRONTEND_CONFIG: FrontendConfig = {
  map: DEFAULT_FRONTEND_MAP_CONFIG,
}

/** 供系统配置页使用的推荐 JSON 模板 */
export const FRONTEND_CONFIG_TEMPLATE = JSON.stringify(
  {
    map: {
      tiandituKey: '',
      defaultLayer: 'img',
      maxZoom: 22,
      imagery: { tiles: [], maxZoom: 20, labelTiles: [] },
      vector: { tiles: [], maxZoom: 18, labelTiles: [] },
    },
  },
  null,
  2,
)

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const trimStr = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const zoomNum = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 10 && v <= 22 ? v : undefined)

function parseTileList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const urls = raw.map(trimStr).filter(Boolean)
  return urls.length > 0 ? urls : undefined
}

function parseLayerConfig(raw: unknown): MapTileLayerConfig | undefined {
  if (!isObject(raw)) return undefined
  const tiles = parseTileList(raw.tiles)
  const maxZoom = zoomNum(raw.maxZoom)
  const labelTiles = parseTileList(raw.labelTiles)
  const cfg: MapTileLayerConfig = {
    ...(tiles ? { tiles } : {}),
    ...(maxZoom != null ? { maxZoom } : {}),
    ...(labelTiles ? { labelTiles } : {}),
  }
  return Object.keys(cfg).length > 0 ? cfg : undefined
}

/** 解析配置值 (JSON 字符串，后端不校验)：非法 JSON 或字段缺失 / 类型不对时使用默认值，不抛异常 */
export function parseFrontendConfig(raw: string | null | undefined): FrontendConfig {
  let v: unknown
  try {
    v = raw ? JSON.parse(raw) : {}
  } catch {
    return DEFAULT_FRONTEND_CONFIG
  }
  const root = isObject(v) ? v : {}
  const rawMap = isObject(root.map) ? root.map : {}
  const tiandituKey = trimStr(rawMap.tiandituKey)
  const defaultLayer = rawMap.defaultLayer === 'vec' ? 'vec' : 'img'
  const maxZoom = zoomNum(rawMap.maxZoom) ?? 22
  const imagery = parseLayerConfig(rawMap.imagery)
  const vector = parseLayerConfig(rawMap.vector)
  return {
    map: {
      tiandituKey,
      defaultLayer,
      maxZoom,
      ...(imagery ? { imagery } : {}),
      ...(vector ? { vector } : {}),
    },
  }
}

/** 只要配置了天地图 Key 或任意自定义影像/矢量瓦片源，地图即可渲染 */
export function hasMapSources(cfg: FrontendMapConfig): boolean {
  return Boolean(cfg.tiandituKey || cfg.imagery?.tiles?.length || cfg.vector?.tiles?.length)
}

/** 生成地图配置指纹，用于系统配置修改后热更新地图实例 */
export function mapConfigSignature(cfg: FrontendMapConfig): string {
  return JSON.stringify(cfg)
}

export type SysConfigStatus = 'idle' | 'loading' | 'ready' | 'error'

interface SysConfigState {
  frontend: FrontendConfig
  status: SysConfigStatus
  /** 已加载配置对应的令牌 (换账号 / 重新登录后需重新加载) */
  token: string | null
  setLoading: (token: string) => void
  setFrontend: (token: string, raw: string | null) => void
  setError: (token: string) => void
  clear: () => void
}

/** 系统配置 (只在内存中，不持久化)：登录后由 loadFrontendConfig 加载，退出登录 / 令牌变化时清空 */
export const useSysConfig = create<SysConfigState>()((set) => ({
  frontend: DEFAULT_FRONTEND_CONFIG,
  status: 'idle',
  token: null,
  setLoading: (token) => set({ status: 'loading', token }),
  setFrontend: (token, raw) => set({ frontend: parseFrontendConfig(raw), status: 'ready', token }),
  setError: (token) => set({ frontend: DEFAULT_FRONTEND_CONFIG, status: 'error', token }),
  clear: () => set({ frontend: DEFAULT_FRONTEND_CONFIG, status: 'idle', token: null }),
}))

// 令牌变化 (退出登录、过期、其他标签页切换账号) 时清空，避免沿用上一个会话的配置
useSession.subscribe((s, prev) => {
  if (s.token !== prev.token) useSysConfig.getState().clear()
})

/** 当前前端地图配置 (天地图 Key + 可选自定义影像/矢量瓦片源) */
export const useFrontendMapConfig = () => useSysConfig((s) => s.frontend.map)

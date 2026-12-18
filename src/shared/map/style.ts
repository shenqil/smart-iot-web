import {
  type LayerSpecification,
  type Map as MapLibreMap,
  type SourceSpecification,
  type StyleSpecification,
  setWorkerUrl,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { tdtTileUrls } from '@/lib/tianditu'
import type { FrontendMapConfig } from '@/stores/sysConfig'
import { type BaseLayerKind, OVERLAY_ANCHOR_LAYER } from './types'

let workerBound = false

/** 绑定 MapLibre Web Worker 脚本地址，避免 Vite 预构建路径下 Worker 504 */
export function ensureMapLibreRuntime() {
  if (workerBound) return
  workerBound = true
  setWorkerUrl(maplibreWorkerUrl)
}

/**
 * 当本地 Style 图层树就绪、可安全调用 addSource / addLayer 时立即执行。
 * 不依赖 map.isStyleLoaded() (后者会因网络瓦片请求在途返回 false)。
 */
export function whenStyleReady(map: MapLibreMap, fn: () => void): () => void {
  if (map.getLayer(OVERLAY_ANCHOR_LAYER)) {
    fn()
    return () => {}
  }
  const onStyle = () => {
    if (map.getLayer(OVERLAY_ANCHOR_LAYER)) {
      map.off('styledata', onStyle)
      fn()
    }
  }
  map.on('styledata', onStyle)
  return () => {
    map.off('styledata', onStyle)
  }
}

export interface ResolvedLayerSource {
  tiles: string[]
  maxZoom: number
  labelTiles: string[]
  labelMaxZoom: number
}

export interface ResolvedBaseLayers {
  img: ResolvedLayerSource | null
  vec: ResolvedLayerSource | null
  hasAny: boolean
  fallbackLayer: BaseLayerKind
}

/** 按 frontend.map 配置解析影像与矢量底图源：自定义瓦片优先，未配时回退天地图 Key */
export function resolveBaseLayers(mapConfig: FrontendMapConfig): ResolvedBaseLayers {
  const key = mapConfig.tiandituKey

  const imgTiles = mapConfig.imagery?.tiles?.length ? mapConfig.imagery.tiles : key ? tdtTileUrls('img', key) : []
  const imgLabels = mapConfig.imagery?.labelTiles?.length
    ? mapConfig.imagery.labelTiles
    : key
      ? tdtTileUrls('cia', key)
      : []

  const vecTiles = mapConfig.vector?.tiles?.length ? mapConfig.vector.tiles : key ? tdtTileUrls('vec', key) : []
  const vecLabels = mapConfig.vector?.labelTiles?.length
    ? mapConfig.vector.labelTiles
    : key
      ? tdtTileUrls('cva', key)
      : []

  const img: ResolvedLayerSource | null = imgTiles.length
    ? {
        tiles: imgTiles,
        maxZoom: mapConfig.imagery?.maxZoom ?? (mapConfig.imagery?.tiles?.length ? 20 : 18),
        labelTiles: imgLabels,
        labelMaxZoom: mapConfig.imagery?.labelTiles?.length ? (mapConfig.imagery?.maxZoom ?? 20) : 18,
      }
    : null

  const vec: ResolvedLayerSource | null = vecTiles.length
    ? {
        tiles: vecTiles,
        maxZoom: mapConfig.vector?.maxZoom ?? 18,
        labelTiles: vecLabels,
        labelMaxZoom: mapConfig.vector?.labelTiles?.length ? (mapConfig.vector?.maxZoom ?? 18) : 18,
      }
    : null

  const preferred = mapConfig.defaultLayer
  const fallbackLayer: BaseLayerKind = preferred === 'vec' ? (vec ? 'vec' : 'img') : img ? 'img' : 'vec'

  return {
    img,
    vec,
    hasAny: Boolean(img || vec),
    fallbackLayer,
  }
}

export function pickAvailableLayer(desired: BaseLayerKind, resolved: ResolvedBaseLayers): BaseLayerKind {
  if (desired === 'img' && resolved.img) return 'img'
  if (desired === 'vec' && resolved.vec) return 'vec'
  return resolved.fallbackLayer
}

export function buildMapStyle({
  mapConfig,
  activeLayer,
  showLabels,
  variant = 'default',
}: {
  mapConfig: FrontendMapConfig
  activeLayer: BaseLayerKind
  showLabels: boolean
  variant?: 'default' | 'screen'
}): StyleSpecification {
  const resolved = resolveBaseLayers(mapConfig)
  const effectiveLayer = pickAvailableLayer(activeLayer, resolved)

  // 超分放大进入 18.5~22 级园区微观视野时平滑淡出 256px 栅格文字注记，避免倾斜视角下文字被放大成马赛克
  const annotationOpacity: ['interpolate', ['linear'], ['zoom'], number, number, number, number, number, number] = [
    'interpolate',
    ['linear'],
    ['zoom'],
    17.6,
    1,
    19.2,
    0.22,
    20.2,
    0,
  ]

  const sources: Record<string, SourceSpecification> = {}
  const layers: LayerSpecification[] = []

  if (resolved.vec) {
    sources['base-vec'] = {
      type: 'raster',
      tiles: resolved.vec.tiles,
      tileSize: 256,
      maxzoom: resolved.vec.maxZoom,
    }
    layers.push({
      id: 'base-vec-layer',
      type: 'raster',
      source: 'base-vec',
      layout: { visibility: effectiveLayer === 'vec' ? 'visible' : 'none' },
    })
  }

  if (resolved.img) {
    sources['base-img'] = {
      type: 'raster',
      tiles: resolved.img.tiles,
      tileSize: 256,
      maxzoom: resolved.img.maxZoom,
    }
    layers.push({
      id: 'base-img-layer',
      type: 'raster',
      source: 'base-img',
      layout: { visibility: effectiveLayer === 'img' ? 'visible' : 'none' },
    })
  }

  if (resolved.vec?.labelTiles.length) {
    sources['base-cva'] = {
      type: 'raster',
      tiles: resolved.vec.labelTiles,
      tileSize: 256,
      maxzoom: resolved.vec.labelMaxZoom,
    }
    layers.push({
      id: 'base-cva-layer',
      type: 'raster',
      source: 'base-cva',
      layout: { visibility: showLabels && effectiveLayer === 'vec' ? 'visible' : 'none' },
      paint: { 'raster-opacity': annotationOpacity },
    })
  }

  if (resolved.img?.labelTiles.length) {
    sources['base-cia'] = {
      type: 'raster',
      tiles: resolved.img.labelTiles,
      tileSize: 256,
      maxzoom: resolved.img.labelMaxZoom,
    }
    layers.push({
      id: 'base-cia-layer',
      type: 'raster',
      source: 'base-cia',
      layout: { visibility: showLabels && effectiveLayer === 'img' ? 'visible' : 'none' },
      paint: { 'raster-opacity': annotationOpacity },
    })
  }

  layers.push({
    id: OVERLAY_ANCHOR_LAYER,
    type: 'background',
    paint: { 'background-opacity': 0 },
  })

  return {
    version: 8,
    // 配置 3D 方向光照，增强建筑体块明暗立面与空间层次
    light: {
      anchor: 'viewport',
      color: '#ffffff',
      intensity: variant === 'screen' ? 0.55 : 0.45,
      position: [1.15, 210, 35],
    },
    sources,
    layers,
  }
}

export function syncBaseLayerVisibility(map: MapLibreMap, activeLayer: BaseLayerKind, showLabels: boolean) {
  const setVis = (id: string, visible: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
  }
  const hasVec = Boolean(map.getLayer('base-vec-layer'))
  const hasImg = Boolean(map.getLayer('base-img-layer'))
  const effective: BaseLayerKind = activeLayer === 'img' ? (hasImg ? 'img' : 'vec') : hasVec ? 'vec' : 'img'
  setVis('base-vec-layer', effective === 'vec')
  setVis('base-img-layer', effective === 'img')
  setVis('base-cva-layer', showLabels && effective === 'vec')
  setVis('base-cia-layer', showLabels && effective === 'img')
}

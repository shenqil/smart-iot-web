import type { Map as MapLibreMap, PointLike } from 'maplibre-gl'
import { createContext, useContext } from 'react'

export const MapContext = createContext<MapLibreMap | null>(null)

const interactiveLayerRegistry = new WeakMap<MapLibreMap, Set<string>>()

/** 注册可点击交互的 WebGL 图层，供 GeoMap.onClick 避开交互要素、仅响应空白处点击 */
export function registerInteractiveLayers(map: MapLibreMap, layerIds: readonly string[]): () => void {
  let set = interactiveLayerRegistry.get(map)
  if (!set) {
    set = new Set<string>()
    interactiveLayerRegistry.set(map, set)
  }
  for (const id of layerIds) set.add(id)
  return () => {
    const current = interactiveLayerRegistry.get(map)
    if (!current) return
    for (const id of layerIds) current.delete(id)
  }
}

/** 判断地图坐标点是否命中了已注册的可交互 WebGL 图层 */
export function hasInteractiveLayerHit(map: MapLibreMap, point: PointLike): boolean {
  const set = interactiveLayerRegistry.get(map)
  if (!set || set.size === 0) return false
  const layers = Array.from(set).filter((id) => Boolean(map.getLayer(id)))
  if (!layers.length) return false
  try {
    return map.queryRenderedFeatures(point, { layers }).length > 0
  } catch {
    return false
  }
}

/** 获取当前 MapLibre 实例 (必须在 GeoMap 子树内调用) */
export function useMap(): MapLibreMap {
  const map = useContext(MapContext)
  if (!map) throw new Error('useMap 必须在 GeoMap 内使用')
  return map
}

/** 获取可选的 MapLibre 实例 (供单元测试 mock GeoMap 时降级) */
export function useOptionalMap(): MapLibreMap | null {
  return useContext(MapContext)
}

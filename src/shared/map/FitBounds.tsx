import { useEffect } from 'react'
import { useOptionalMap } from './context'
import { calcLngLatBounds } from './geometry'
import type { FitPadding, LngLat } from './types'

const DEFAULT_PADDING: FitPadding = { top: 84, right: 40, bottom: 24, left: 40 }

/**
 * 视野自动包含全部坐标点 (仅在坐标集合签名变化时触发，适配完成后立即断开 ResizeObserver)
 */
export function FitBounds({
  points,
  padding,
  maxZoom = 13,
}: {
  /** 纳入视野的坐标列表：[经度, 纬度] */
  points: readonly LngLat[]
  padding?: Partial<FitPadding>
  maxZoom?: number
}) {
  const map = useOptionalMap()
  const sig = points.map((p) => `${p[0]},${p[1]}`).join('|')
  const pad = { ...DEFAULT_PADDING, ...padding }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 只在坐标集合签名变化时调整视野
  useEffect(() => {
    if (!map) return
    const bounds = calcLngLatBounds(points)
    if (!bounds) return
    let fitted = false
    let observer: ResizeObserver | null = null
    const apply = () => {
      if (fitted) return
      map.resize()
      const el = map.getContainer()
      if (el.clientWidth < 20 || el.clientHeight < 20) return
      fitted = true
      observer?.disconnect()
      observer = null
      const isSinglePoint =
        Math.abs(bounds.getEast() - bounds.getWest()) < 1e-6 && Math.abs(bounds.getNorth() - bounds.getSouth()) < 1e-6
      if (isSinglePoint) {
        const c = bounds.getCenter()
        map.jumpTo({
          center: [c.lng, c.lat],
          zoom: Math.min(17, maxZoom),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        })
        return
      }
      map.fitBounds(bounds, {
        padding: pad,
        maxZoom,
        pitch: map.getPitch(),
        bearing: map.getBearing(),
        duration: 0,
      })
    }
    apply()
    if (!fitted) {
      observer = new ResizeObserver(() => apply())
      observer.observe(map.getContainer())
    }
    return () => {
      observer?.disconnect()
    }
  }, [sig, map])

  return null
}

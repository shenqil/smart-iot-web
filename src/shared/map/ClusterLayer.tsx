import { Marker } from 'maplibre-gl'
import { useEffect, useEffectEvent, useMemo, useRef } from 'react'
import Supercluster from 'supercluster'
import { useOptionalMap } from './context'
import { type ClusterItem, clusterIcon, type MarkerDescriptor, syncMarkerElement } from './markers'
import { MAX_MAP_ZOOM, type MapInstance } from './types'

interface PointProps {
  index: number
  alarm: number
}

interface ClusterProps {
  alarm: number
}

interface PoolEntry {
  marker: Marker
  el: HTMLElement
  sig: string
  action?: () => void
}

/** 根据地图当前最大缩放层级动态计算解聚层级，避免 maxZoom <= 19 时同坐标点永远无法散开 */
function resolveUnclusterZoom(map: MapInstance | null): number {
  const maxZ = map?.getMaxZoom?.() ?? MAX_MAP_ZOOM
  return Math.min(19, Math.max(15, Math.floor(maxZ) - 1))
}

/** 读取带 20% 缓冲区的当前视口边界，避免为屏幕外设备创建 DOM Marker */
function paddedViewportBBox(map: MapInstance): [number, number, number, number] {
  const b = map.getBounds()
  if (!b) return [-180, -85, 180, 85]
  const w = b.getWest()
  const s = b.getSouth()
  const e = b.getEast()
  const n = b.getNorth()
  const padLng = Math.max(0.002, (e - w) * 0.2)
  const padLat = Math.max(0.002, (n - s) * 0.2)
  return [Math.max(-180, w - padLng), Math.max(-85, s - padLat), Math.min(180, e + padLng), Math.min(85, n + padLat)]
}

/**
 * 高性能可聚合标点图层 (Supercluster + 视口裁剪 + DOM 节点池 + map 重建生命周期绑定)
 */
export function ClusterLayer({ items, maxClusterRadius = 48 }: { items: ClusterItem[]; maxClusterRadius?: number }) {
  const map = useOptionalMap()
  const poolRef = useRef<Map<string, PoolEntry>>(new Map())
  const poolMapRef = useRef<MapInstance | null>(null)
  const unclusterZoom = resolveUnclusterZoom(map)

  const getItems = useEffectEvent(() => items)

  const sig = items
    .map((it) => `${it.id}@${it.position[0]},${it.position[1]}:${it.sig}:${it.zIndexOffset ?? 0}`)
    .join('|')

  // biome-ignore lint/correctness/useExhaustiveDependencies: 按几何与状态签名重建空间索引
  const index = useMemo(() => {
    const sc = new Supercluster<PointProps, ClusterProps>({
      radius: maxClusterRadius,
      maxZoom: unclusterZoom,
      map: (p) => ({ alarm: p.alarm }),
      reduce: (acc, p) => {
        acc.alarm += p.alarm
      },
    })
    sc.load(
      items.map((it, idx) => ({
        type: 'Feature' as const,
        properties: { index: idx, alarm: it.alarm ? 1 : 0 },
        geometry: {
          type: 'Point' as const,
          coordinates: it.position,
        },
      })),
    )
    return sc
  }, [sig, maxClusterRadius, unclusterZoom])

  // map 实例变更 (例如系统配置热更新重建地图) 时立刻清空旧池，确保新 map 重新挂载全部标点
  useEffect(() => {
    if (poolMapRef.current && poolMapRef.current !== map) {
      for (const entry of poolRef.current.values()) entry.marker.remove()
      poolRef.current.clear()
    }
    poolMapRef.current = map
  }, [map])

  useEffect(() => {
    if (!map) return
    const pool = poolRef.current
    let renderedKey = ''

    const syncClusters = (force: boolean) => {
      const zoom = Math.floor(map.getZoom())
      const bbox = paddedViewportBBox(map)
      const viewKey = `${zoom}:${bbox.map((v) => v.toFixed(4)).join(',')}`
      if (!force && renderedKey === viewKey) return
      renderedKey = viewKey

      const currentItems = getItems()
      const features = index.getClusters(bbox, zoom)
      const activeKeys = new Set<string>()

      const overlapGroups = new Map<string, string[]>()
      if (zoom > unclusterZoom) {
        for (const f of features) {
          const props = f.properties as PointProps & { cluster?: boolean }
          if (props.cluster) continue
          const it = currentItems[props.index]
          if (!it) continue
          const coordKey = `${it.position[0].toFixed(5)},${it.position[1].toFixed(5)}`
          const list = overlapGroups.get(coordKey) ?? []
          list.push(`p:${it.id}`)
          overlapGroups.set(coordKey, list)
        }
      }

      for (const f of features) {
        const [lng, lat] = f.geometry.coordinates
        const props = f.properties as
          | (PointProps & { cluster?: false })
          | (ClusterProps & {
              cluster: true
              cluster_id: number
              point_count: number
            })

        let key: string
        let desc: MarkerDescriptor
        let title: string
        let itemSig: string
        let zIndex = 100
        let offset: [number, number] = [0, 0]
        let action: (() => void) | undefined

        if (props.cluster) {
          const cid = props.cluster_id
          const count = props.point_count
          const hasAlarm = props.alarm > 0
          key = `c:${cid}`
          desc = clusterIcon(count, hasAlarm)
          title = `聚合 ${count} 台设备${hasAlarm ? ' (含告警)' : ''}，点击放大展开`
          itemSig = `clu:${count}:${hasAlarm ? 1 : 0}`
          zIndex = hasAlarm ? 900 : 500
          action = () => {
            const targetZoom = Math.min(Math.max(index.getClusterExpansionZoom(cid), map.getZoom() + 1.5), MAX_MAP_ZOOM)
            map.easeTo({ center: [lng, lat], zoom: targetZoom, duration: 420 })
          }
        } else {
          const it = currentItems[props.index]
          if (!it) continue
          key = `p:${it.id}`
          desc = it.icon
          title = it.title
          itemSig = it.sig
          zIndex = 100 + (it.zIndexOffset ?? 0)
          const itemId = it.id
          action = it.onClick
            ? () =>
                getItems()
                  .find((x) => x.id === itemId)
                  ?.onClick?.()
            : undefined

          if (zoom > unclusterZoom) {
            const siblings = overlapGroups.get(`${it.position[0].toFixed(5)},${it.position[1].toFixed(5)}`)
            if (siblings && siblings.length > 1) {
              const pos = siblings.indexOf(key)
              const angle = (2 * Math.PI * pos) / siblings.length - Math.PI / 2
              const r = 24
              offset = [Math.round(Math.cos(angle) * r), Math.round(Math.sin(angle) * r)]
            }
          }
        }

        activeKeys.add(key)
        const entry = pool.get(key)
        if (!entry) {
          const el = document.createElement('div')
          syncMarkerElement(el, desc, { title, interactive: Boolean(action) })
          el.style.zIndex = String(zIndex)
          const marker = new Marker({
            element: el,
            anchor: 'center',
            offset,
            pitchAlignment: 'viewport',
            rotationAlignment: 'viewport',
          })
            .setLngLat([lng, lat])
            .addTo(map)
          const created: PoolEntry = { marker, el, sig: itemSig, action }
          el.addEventListener('click', (e) => {
            if (!created.action) return
            e.stopPropagation()
            created.action()
          })
          el.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && created.action) {
              e.preventDefault()
              e.stopPropagation()
              created.action()
            }
          })
          pool.set(key, created)
        } else {
          entry.action = action
          entry.marker.setLngLat([lng, lat])
          entry.marker.setOffset(offset)
          entry.el.style.zIndex = String(zIndex)
          if (entry.sig !== itemSig) {
            entry.sig = itemSig
            syncMarkerElement(entry.el, desc, { title, interactive: Boolean(action) })
          }
        }
      }

      for (const [k, entry] of pool) {
        if (!activeKeys.has(k)) {
          entry.marker.remove()
          pool.delete(k)
        }
      }
    }

    syncClusters(true)
    const onViewportChange = () => syncClusters(false)
    map.on('zoom', onViewportChange)
    map.on('moveend', onViewportChange)
    return () => {
      map.off('zoom', onViewportChange)
      map.off('moveend', onViewportChange)
    }
  }, [map, index, unclusterZoom])

  useEffect(() => {
    return () => {
      for (const entry of poolRef.current.values()) entry.marker.remove()
      poolRef.current.clear()
      poolMapRef.current = null
    }
  }, [])

  return null
}

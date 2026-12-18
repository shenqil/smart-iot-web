import { describe, expect, it } from 'vitest'
import { tdtTileUrls } from '@/lib/tianditu'
import {
  buildFenceWallGeometry,
  calcLngLatBounds,
  closeRing,
  formatArea,
  pointInPolygon,
  polygonAreaSqMeters,
  polygonCentroid,
  polygonVisualCenter,
} from './geometry'
import { clusterIcon, deviceClusterItem, deviceMarkerIcon, syncMarkerElement } from './markers'
import {
  clampSpatialBaseHeight,
  computeZoneDeviceStats,
  exportSpatialGeoJson,
  parseImportedGeoJson,
  type SpatialFeature,
} from './spatial'
import { buildMapStyle, resolveBaseLayers } from './style'
import { CHINA_CENTER, fromLngLat, type LngLat, toLngLat } from './types'

describe('shared/map 工具与几何算法', () => {
  it('展开天地图 8 个子域名瓦片地址', () => {
    const urls = tdtTileUrls('img', 'tk_123')
    expect(urls).toHaveLength(8)
    expect(urls[0]).toContain('https://t0.tianditu.gov.cn/img_w/wmts?')
    expect(urls[7]).toContain('https://t7.tianditu.gov.cn/img_w/wmts?')
    expect(urls[0]).toContain('TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=tk_123')
  })

  it('全站坐标统一为 [经度, 纬度]', () => {
    expect(CHINA_CENTER).toEqual([105, 35])
    expect(toLngLat({ longitude: 120.1, latitude: 30.2 })).toEqual([120.1, 30.2])
    expect(toLngLat({ longitude: null, latitude: 30 })).toBeNull()
    expect(toLngLat({ longitude: 200, latitude: 30 })).toBeNull()
    expect(fromLngLat([120.1, 30.2])).toEqual({ longitude: 120.1, latitude: 30.2 })
    expect(fromLngLat(null)).toEqual({ longitude: undefined, latitude: undefined })
  })

  it('计算 [经度, 纬度] 包围盒', () => {
    expect(calcLngLatBounds([])).toBeNull()
    const b = calcLngLatBounds([
      [120.1, 30.2],
      [121.8, 31.5],
    ])
    expect(b?.getWest()).toBeCloseTo(120.1)
    expect(b?.getSouth()).toBeCloseTo(30.2)
    expect(b?.getEast()).toBeCloseTo(121.8)
    expect(b?.getNorth()).toBeCloseTo(31.5)
  })

  it('闭合顶点环不重复首尾', () => {
    const ring: LngLat[] = [
      [1, 1],
      [2, 1],
      [2, 2],
    ]
    expect(closeRing(ring)).toHaveLength(4)
    expect(closeRing(closeRing(ring))).toHaveLength(4)
  })

  it('视觉中心 (polylabel) 对 L 形凹多边形始终落在内部', () => {
    const lShape: LngLat[] = [
      [120.0, 30.0],
      [120.01, 30.0],
      [120.01, 30.002],
      [120.002, 30.002],
      [120.002, 30.01],
      [120.0, 30.01],
      [120.0, 30.0],
    ]
    const centroid = polygonCentroid(lShape)
    expect(pointInPolygon(centroid, [lShape])).toBe(false)
    const visual = polygonVisualCenter([lShape])
    expect(pointInPolygon(visual, [lShape])).toBe(true)

    // 极狭长多边形 (约 50km x 0.1m) 不应发生网格爆炸且中心落在多边形内
    const skinny: LngLat[] = [
      [120.0, 30.0],
      [120.5, 30.0],
      [120.5, 30.000001],
      [120.0, 30.000001],
      [120.0, 30.0],
    ]
    const t0 = performance.now()
    const skinnyCenter = polygonVisualCenter([skinny])
    expect(performance.now() - t0).toBeLessThan(200)
    expect(skinnyCenter[0]).toBeGreaterThanOrEqual(120.0)
    expect(skinnyCenter[0]).toBeLessThanOrEqual(120.5)
  })

  it('buildFenceWallGeometry 生成单个带内洞的无缝 Polygon，消除拐角接缝', () => {
    const square: LngLat[] = [
      [120.1, 30.2],
      [120.102, 30.2],
      [120.102, 30.202],
      [120.1, 30.202],
      [120.1, 30.2],
    ]
    const geom = buildFenceWallGeometry(square, 2)
    expect(geom?.type).toBe('Polygon')
    expect(geom?.coordinates).toHaveLength(2)
    // 外环与内洞均首尾闭合且包含中心点仅在外环内、在内洞内 (即空心墙体不含中心点)
    const center: LngLat = [120.101, 30.201]
    expect(pointInPolygon(center, geom?.coordinates as LngLat[][])).toBe(false)
  })

  it('面积计算与格式化支持平方米和亩', () => {
    // 约 100m x 100m 的地块
    const rect: LngLat[] = [
      [120.0, 30.0],
      [120.00104, 30.0],
      [120.00104, 30.000905],
      [120.0, 30.000905],
      [120.0, 30.0],
    ]
    const area = polygonAreaSqMeters([rect])
    expect(area).toBeGreaterThan(9500)
    expect(area).toBeLessThan(10500)
    expect(formatArea(area)).toContain('亩')
    expect(formatArea(area, true)).toContain('亩')
  })

  it('无天地图 Key 时仅凭自定义影像瓦片源即可独立构建 Style，并含 3D 光照', () => {
    const mapConfig = {
      tiandituKey: '',
      defaultLayer: 'img' as const,
      maxZoom: 22,
      imagery: { tiles: ['https://t.example.com/{z}/{x}/{y}.webp'], maxZoom: 20 },
    }
    const resolved = resolveBaseLayers(mapConfig)
    expect(resolved.hasAny).toBe(true)
    expect(resolved.img?.tiles).toEqual(['https://t.example.com/{z}/{x}/{y}.webp'])
    expect(resolved.vec).toBeNull()

    const style = buildMapStyle({ mapConfig, activeLayer: 'img', showLabels: true, variant: 'screen' })
    expect(style.sources['base-img']).toBeDefined()
    expect(style.sources['base-vec']).toBeUndefined()
    expect(style.sources['base-cia']).toBeUndefined()
    expect(style.light).toBeDefined()
  })

  it('点面联动统计区域内设备数与告警数，并支持标准 GeoJSON 导入导出', () => {
    const f: SpatialFeature = {
      type: 'Feature',
      id: 'g1',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [120.1, 30.2],
            [120.102, 30.2],
            [120.102, 30.202],
            [120.1, 30.202],
            [120.1, 30.2],
          ],
        ],
      },
      properties: { name: '1号温室', kind: 'building', height: 8, baseHeight: 0, color: 'emerald' },
    }
    const stats = computeZoneDeviceStats(
      [f],
      [
        { id: 'd1', online: true, alarms: 2, longitude: 120.101, latitude: 30.201 },
        { id: 'd2', online: false, alarms: 0, longitude: 120.1015, latitude: 30.2015 },
        { id: 'd3', online: true, alarms: 1, longitude: 120.2, latitude: 30.3 },
      ],
    )
    expect(stats.get('g1')).toMatchObject({ total: 2, online: 1, offline: 1, alarmDevices: 1, alarmCount: 2 })

    const raw = exportSpatialGeoJson({
      camera: { center: [120.101, 30.201], zoom: 17.5, pitch: 50, bearing: -12 },
      features: [f],
    })
    const imported = parseImportedGeoJson(raw, new Set(), new Set())
    expect(imported.features).toHaveLength(1)
    expect(imported.features[0]?.properties.name).toBe('1号温室')
    expect(imported.camera?.pitch).toBe(50)
  })

  it('设备聚合项使用 [经度, 纬度] 位置，并转义名称', () => {
    const item = deviceClusterItem(
      { id: 'a', name: '<气象站>', online: true, alarms: 0, longitude: 120, latitude: 30 },
      { theme: 'light' },
    )
    expect(item.position).toEqual([120, 30])
    expect(item.icon.html).toContain('&lt;气象站&gt;')
  })

  it('增量同步 DOM Marker 节点并保留全部 maplibregl-* 状态类 (含 draggable/covered) 与无障碍属性', () => {
    const el = document.createElement('div')
    el.classList.add('maplibregl-marker', 'maplibregl-marker-draggable', 'maplibregl-marker-covered')
    const icon = deviceMarkerIcon({
      name: '气象站',
      online: true,
      alarms: 2,
      kind: 'weather',
      selected: true,
      theme: 'dark',
    })
    syncMarkerElement(el, icon, { title: '气象站 · 2 条未处理告警', interactive: true })
    expect(el.classList.contains('maplibregl-marker')).toBe(true)
    expect(el.classList.contains('maplibregl-marker-draggable')).toBe(true)
    expect(el.classList.contains('maplibregl-marker-covered')).toBe(true)
    expect(el.classList.contains('is-alarm')).toBe(true)
    expect(el.classList.contains('is-sel')).toBe(true)
    expect(el.getAttribute('role')).toBe('button')
    syncMarkerElement(el, clusterIcon(15, true), { interactive: false })
    expect(el.classList.contains('maplibregl-marker')).toBe(true)
    expect(el.classList.contains('maplibregl-marker-draggable')).toBe(true)
    expect(el.classList.contains('siot-clu')).toBe(true)
    expect(el.hasAttribute('role')).toBe(false)
  })

  it('baseHeight 先舍入再校验 < height，parseImportedGeoJson 与后端限制完全对齐', () => {
    expect(clampSpatialBaseHeight('building', 10.04, 9.96)).toBe(0)
    expect(clampSpatialBaseHeight('building', 10.04, 9.4)).toBe(9.4)

    const tooManyVertices: LngLat[] = Array.from({ length: 505 }, (_, i) => [
      120 + Math.cos((i / 505) * Math.PI * 2) * 0.01,
      30 + Math.sin((i / 505) * Math.PI * 2) * 0.01,
    ])
    const imported = parseImportedGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        camera: { center: [999, 30], zoom: 17, pitch: 45, bearing: 0 },
        features: [
          {
            type: 'Feature',
            id: 'over_vertices',
            geometry: { type: 'Polygon', coordinates: [tooManyVertices] },
            properties: { name: '超顶点', kind: 'fence', height: 5, color: 'cyan' },
          },
          {
            type: 'Feature',
            id: 'degenerate',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [120, 30],
                  [120, 30],
                  [120, 30],
                  [120, 30],
                ],
              ],
            },
            properties: { name: '退化环', kind: 'fence', height: 5, color: 'cyan' },
          },
          {
            type: 'Feature',
            id: 'ok_short_id',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [120.1, 30.2],
                  [120.2, 30.2],
                  [120.2, 30.3],
                  [120.1, 30.2],
                ],
              ],
            },
            properties: { name: '正常建筑', kind: 'building', height: 10.04, baseHeight: 9.96, color: 'emerald' },
          },
        ],
      }),
      new Set(),
      new Set(),
    )
    expect(imported.camera).toBeUndefined()
    expect(imported.skipped).toBe(2)
    expect(imported.features).toHaveLength(1)
    expect(imported.features[0]?.id).toBe('ok_short_id')
    expect(imported.features[0]?.properties.baseHeight).toBeUndefined()
  })
})

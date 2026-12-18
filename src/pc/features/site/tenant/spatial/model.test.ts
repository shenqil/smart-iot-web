import {
  DEFAULT_BUILDING_HEIGHT,
  DEFAULT_FENCE_HEIGHT,
  type LngLat,
  type SpatialFeature,
  spatialSceneSignature,
} from '@shared/map'
import { describe, expect, it } from 'vitest'
import {
  changedDeviceLocations,
  defaultMeta,
  featuresFromSnapshot,
  freshName,
  normalizeFeatures,
  toTerraDrawFeature,
} from './model'

const ring: LngLat[] = [
  [120.1, 30.2],
  [120.2, 30.2],
  [120.2, 30.3],
  [120.1, 30.2],
]

const makeFeature = (overrides: Partial<SpatialFeature['properties']> = {}, id = 'f1'): SpatialFeature => ({
  type: 'Feature',
  id,
  geometry: { type: 'Polygon', coordinates: [ring] },
  properties: {
    name: '一号地',
    kind: 'fence',
    height: DEFAULT_FENCE_HEIGHT,
    color: 'cyan',
    ...overrides,
  },
})

describe('featuresFromSnapshot / toTerraDrawFeature', () => {
  it('忽略选点、中点等辅助要素，按 id 保留已有业务属性，新图形应用 fallback 且不静默截断', () => {
    const meta = new Map([
      ['a', makeFeature({ name: '1号温室', kind: 'building', height: 10, color: 'emerald' }).properties],
    ])
    const out = featuresFromSnapshot(
      [
        {
          id: 'pt',
          properties: { mode: 'select', selectionPoint: true },
          geometry: { type: 'Point', coordinates: [120, 30] },
        },
        { id: 'a', properties: { mode: 'polygon' }, geometry: { type: 'Polygon', coordinates: [ring] } },
        { id: 'b', properties: { mode: 'rectangle' }, geometry: { type: 'Polygon', coordinates: [ring] } },
      ],
      meta,
      { kind: 'area', ...defaultMeta('area') },
    )
    expect(out).toHaveLength(2)
    expect(out[0]?.properties).toMatchObject({ name: '1号温室', kind: 'building', height: 10, color: 'emerald' })
    expect(out[1]?.properties).toMatchObject({ name: '分区 1', kind: 'area', height: 0, color: 'emerald' })
  })

  it('toTerraDrawFeature 附带 kind 与 color 供画布动态着色', () => {
    const td = toTerraDrawFeature(makeFeature({ kind: 'building', color: 'amber', height: 14 }))
    expect(td.properties).toMatchObject({ mode: 'polygon', kind: 'building', color: 'amber' })
    expect(td.geometry.type).toBe('Polygon')
  })
})

describe('normalizeFeatures / spatialSceneSignature', () => {
  it('空白名称自动编号，area 高度归零，building 校验 baseHeight', () => {
    const out = normalizeFeatures([
      makeFeature({ name: '  ', kind: 'building', height: 12, baseHeight: 15 }, 'b1'),
      makeFeature({ name: '  ', kind: 'area', height: 8 }, 'a1'),
    ])
    expect(out[0]?.properties).toMatchObject({ name: '建筑 1', height: DEFAULT_BUILDING_HEIGHT })
    expect(out[0]?.properties.baseHeight).toBeUndefined()
    expect(out[1]?.properties).toMatchObject({ name: '分区 1', height: 0 })
    expect(freshName('fence', new Set(['围栏 1']))).toBe('围栏 2')
  })

  it('签名忽略名称首尾空白', () => {
    expect(spatialSceneSignature({ features: [makeFeature()] })).toBe(
      spatialSceneSignature({ features: [makeFeature({ name: '一号地 ' })] }),
    )
  })
})

describe('changedDeviceLocations', () => {
  it('支持坐标新增、移动与清空 (null, null)，忽略未变动的设备', () => {
    const originals = new Map<string, LngLat | null>([
      ['SN1', [120.1, 30.2]],
      ['SN2', [120.2, 30.3]],
      ['SN3', null],
      ['SN4', [120.4, 30.4]],
    ])
    const drafts = new Map<string, LngLat | null>([
      ['SN1', [120.1, 30.2]], // 未变
      ['SN2', [120.25, 30.35]], // 移动
      ['SN3', [120.3, 30.3]], // 新落点
      ['SN4', null], // 清除定位
    ])
    expect(changedDeviceLocations(originals, drafts)).toEqual([
      { deviceSn: 'SN2', longitude: 120.25, latitude: 30.35 },
      { deviceSn: 'SN3', longitude: 120.3, latitude: 30.3 },
      { deviceSn: 'SN4', longitude: null, latitude: null },
    ])
  })
})

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LngLatInputs } from '@/components/map/LngLatInputs'
import { SPATIAL_ID_STRATEGY } from '@/features/site/tenant/spatial/SpatialEditor'
import { hasInteractiveLayerHit, MapContext } from './context'
import { MapMarker } from './MapMarker'
import { SpatialLayer } from './SpatialLayer'
import type { SpatialFeature } from './spatial'
import { OVERLAY_ANCHOR_LAYER } from './types'

const markerInstances = vi.hoisted(
  () => [] as { element: HTMLElement; popup: unknown; togglePopup: ReturnType<typeof vi.fn> }[],
)

vi.mock('maplibre-gl', async () => {
  const actual = await vi.importActual<typeof import('maplibre-gl')>('maplibre-gl')
  class FakePopup {
    setDOMContent() {
      return this
    }
    remove = vi.fn()
  }
  class FakeMarker {
    element: HTMLElement
    popup: unknown = null
    togglePopup = vi.fn()
    constructor(opts: { element: HTMLElement }) {
      this.element = opts.element
      this.element.classList.add('maplibregl-marker')
      markerInstances.push(this)
    }
    setLngLat() {
      return this
    }
    addTo(map: { container?: HTMLElement }) {
      map.container?.appendChild(this.element)
      return this
    }
    setDraggable() {
      return this
    }
    setPopup(p: unknown) {
      this.popup = p
      return this
    }
    on() {
      return this
    }
    off() {
      return this
    }
    remove() {
      this.element.remove()
    }
  }
  return {
    ...actual,
    Marker: FakeMarker,
    Popup: FakePopup,
  }
})

afterEach(() => {
  cleanup()
  markerInstances.length = 0
})

describe('地图组件回归测试', () => {
  it('MapMarker 带 popup 时放行点击冒泡，确保 MapLibre Marker._onMapClick 可正常弹出气泡', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const bubbled = vi.fn()
    container.addEventListener('click', bubbled)

    const fakeMap = { container } as unknown as import('maplibre-gl').Map
    render(
      <MapContext.Provider value={fakeMap}>
        <MapMarker position={[120.1, 30.2]} popup={<div>园区详情气泡</div>} />
      </MapContext.Provider>,
    )

    expect(markerInstances).toHaveLength(1)
    fireEvent.click(markerInstances[0].element)
    expect(bubbled).toHaveBeenCalledTimes(1)
    container.remove()
  })

  it('SpatialLayer 点击 3D 建筑命中多层时仅触发一次 onFeatureClick，并向 GeoMap 注册拦截命中', () => {
    const listeners = new Map<string, ((e: unknown) => void)[]>()
    const layers = new Set<string>([OVERLAY_ANCHOR_LAYER])
    const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>()
    const canvas = { style: { cursor: '' } }
    const container = document.createElement('div')

    const fakeMap = {
      container,
      getStyle: () => ({}),
      getPitch: () => 50,
      getCanvas: () => canvas,
      getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
      getSource: (id: string) => sources.get(id),
      addSource: (id: string) => {
        sources.set(id, { setData: vi.fn() })
      },
      addLayer: (l: { id: string }) => {
        layers.add(l.id)
      },
      removeLayer: (id: string) => {
        layers.delete(id)
      },
      removeSource: (id: string) => {
        sources.delete(id)
      },
      setPaintProperty: vi.fn(),
      setFilter: vi.fn(),
      on: (ev: string, fn: (e: unknown) => void) => {
        const arr = listeners.get(ev) ?? []
        arr.push(fn)
        listeners.set(ev, arr)
      },
      off: (ev: string, fn: (e: unknown) => void) => {
        const arr = listeners.get(ev) ?? []
        listeners.set(
          ev,
          arr.filter((x) => x !== fn),
        )
      },
      // 模拟点击 3D 建筑同时命中立体层与地面 fill 层
      queryRenderedFeatures: vi.fn(() => [{ properties: { id: 'b1' } }, { properties: { id: 'b1' } }]),
    } as unknown as import('maplibre-gl').Map

    const bldg: SpatialFeature = {
      type: 'Feature',
      id: 'b1',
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
      properties: { name: '1号温室', kind: 'building', height: 10, color: 'emerald' },
    }

    const onFeatureClick = vi.fn()
    const { unmount } = render(
      <MapContext.Provider value={fakeMap}>
        <SpatialLayer features={[bldg]} showLabels={false} onFeatureClick={onFeatureClick} />
      </MapContext.Provider>,
    )

    // GeoMap.onClick 通过 hasInteractiveLayerHit 判定命中 3D 图层，不会误清空弹窗
    expect(hasInteractiveLayerHit(fakeMap, [100, 100])).toBe(true)

    // 触发 map click，SpatialLayer 仅回调一次
    act(() => {
      for (const fn of listeners.get('click') ?? []) {
        fn({ point: [100, 100], originalEvent: { target: document.createElement('canvas') } })
      }
    })
    expect(onFeatureClick).toHaveBeenCalledTimes(1)
    expect(onFeatureClick).toHaveBeenCalledWith(bldg)

    // Hover 后卸载应复位光标
    act(() => {
      for (const fn of listeners.get('mousemove') ?? []) {
        fn({ point: [100, 100], originalEvent: { target: document.createElement('canvas') } })
      }
    })
    expect(canvas.style.cursor).toBe('pointer')
    unmount()
    expect(canvas.style.cursor).toBe('')
  })

  it('SPATIAL_ID_STRATEGY 接受后端合法的短 ID 与 UUID，拒绝空串或超长 ID', () => {
    expect(SPATIAL_ID_STRATEGY.isValidId('f1')).toBe(true)
    expect(SPATIAL_ID_STRATEGY.isValidId('imp_abc_1')).toBe(true)
    expect(SPATIAL_ID_STRATEGY.isValidId(SPATIAL_ID_STRATEGY.getId())).toBe(true)
    expect(SPATIAL_ID_STRATEGY.isValidId('')).toBe(false)
    expect(SPATIAL_ID_STRATEGY.isValidId('   ')).toBe(false)
    expect(SPATIAL_ID_STRATEGY.isValidId('x'.repeat(65))).toBe(false)
  })

  it('LngLatInputs 清空其中一格时立即通知父级 null 避免残留旧坐标，同时提示成对填写', () => {
    const onChange = vi.fn()
    render(<LngLatInputs value={[120.1, 30.2]} onChange={onChange} />)
    const lngInput = screen.getByPlaceholderText('经度')
    fireEvent.change(lngInput, { target: { value: '' } })
    expect(onChange).toHaveBeenCalledWith(null)
    expect(screen.getByText('请同时填写经纬度，或两格均清空')).toBeInTheDocument()
  })
})

import type { SpatialFeature } from '@shared/map'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteDetail, SiteDevice } from '../api'
import { type SpatialChrome, SpatialPanel } from './SpatialPanel'

vi.mock('react-router', () => ({
  useBlocker: () => ({ state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }),
}))

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 1,
}))

vi.mock('@/features/dict/api', () => ({
  useDeviceTypes: () => ({
    byId: new Map(),
    nameOf: () => '传感器',
    options: [],
  }),
}))

const spatialData = vi.hoisted(() => ({
  current: {
    siteId: 10,
    features: [] as SpatialFeature[],
  },
}))

const devicesData = vi.hoisted(() => ({
  current: [] as SiteDevice[],
}))

vi.mock('../api', () => ({
  tenantSiteKeys: {
    all: (cid: number) => ['tenant', cid, 'sites'],
    detail: (cid: number, id: number) => ['tenant', cid, 'sites', 'detail', id],
    spatial: (cid: number, id: number) => ['tenant', cid, 'sites', id, 'spatial'],
    devices: (cid: number, id: number) => ['tenant', cid, 'sites', id, 'devices'],
  },
  tenantSiteSpatialQuery: (_cid: number, id: number) => ({
    queryKey: ['tenant', 1, 'sites', id, 'spatial'],
    queryFn: async () => spatialData.current,
  }),
  tenantSiteApi: () => ({
    devices: async () => ({
      page: 1,
      pageSize: 100,
      totalCount: devicesData.current.length,
      records: devicesData.current,
    }),
    saveSpatial: vi.fn(),
    updateDeviceLocations: vi.fn(),
  }),
}))

vi.mock('./SpatialEditor', () => ({
  SpatialEditor: () => <div data-testid="spatial-editor" />,
  fitCoords: vi.fn(),
}))

vi.mock('@shared/map', async () => {
  const actual = await vi.importActual<typeof import('@shared/map')>('@shared/map')
  return {
    ...actual,
    GeoMap: ({ children }: { children?: ReactNode }) => <div data-testid="geo-map">{children}</div>,
    MapMarker: () => null,
    SpatialLayer: () => null,
  }
})

const site: SiteDetail = {
  id: 10,
  companyId: 1,
  name: '示范园',
  description: '',
  address: '',
  province: '',
  city: '',
  district: '',
  longitude: 120.1,
  latitude: 30.2,
  coverImage: '',
  images: [],
  properties: {},
  status: 'active',
  deviceCount: 1,
  spatialCount: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  cleanup()
  spatialData.current = { siteId: 10, features: [] }
  devicesData.current = []
})

describe('SpatialPanel 状态与 Undo 回归测试', () => {
  it('园区含已定位设备时，初次进入页面 dirty 必须保持 false，不得误拦截离开', async () => {
    spatialData.current = {
      siteId: 10,
      features: [
        {
          type: 'Feature',
          id: 'f1',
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
          properties: { name: '1号大棚', kind: 'building', height: 8, color: 'emerald' },
        },
      ],
    }
    devicesData.current = [
      {
        companyId: 1,
        deviceSn: 'DEV-001',
        name: '气象站',
        description: '',
        deviceTypeId: 1,
        readInterval: 60,
        longitude: 120.15,
        latitude: 30.25,
        coverImage: '',
        macAddress: '',
        simCard: '',
        sensorChannels: 0,
        relayChannels: 0,
        status: 'active',
        online: true,
        onlineState: 'online',
        createdBy: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]

    let latestChrome: SpatialChrome | null = null
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <SpatialPanel
          site={site}
          onChrome={(c) => {
            latestChrome = c
          }}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByDisplayValue('1号大棚')).toBeInTheDocument()
    await waitFor(() => {
      expect(latestChrome).not.toBeNull()
      expect(latestChrome?.dirty).toBe(false)
      expect(latestChrome?.canSave).toBe(false)
    })
  })

  it('连续输入修改要素名称会合并为一次 Undo 历史，点击撤销一步回到原名称', async () => {
    spatialData.current = {
      siteId: 10,
      features: [
        {
          type: 'Feature',
          id: 'f1',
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
          properties: { name: '1号大棚', kind: 'building', height: 8, color: 'emerald' },
        },
      ],
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <SpatialPanel site={site} />
      </QueryClientProvider>,
    )

    const input = await screen.findByDisplayValue('1号大棚')
    fireEvent.change(input, { target: { value: '2号' } })
    fireEvent.change(input, { target: { value: '2号温室' } })
    fireEvent.change(input, { target: { value: '2号智能温室' } })
    expect(screen.getByDisplayValue('2号智能温室')).toBeInTheDocument()

    // 连续 3 次击键合并为 1 步 Undo，点一次撤销按钮直接回到最初名称
    const undoBtn = container.querySelector('button .anticon-undo')?.closest('button')
    expect(undoBtn).not.toBeNull()
    fireEvent.click(undoBtn as HTMLButtonElement)
    expect(screen.getByDisplayValue('1号大棚')).toBeInTheDocument()
  })
})

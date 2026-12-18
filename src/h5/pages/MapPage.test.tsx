import { readFileSync } from 'node:fs'
import type { AppDevice } from '@shared/api/device'
import { ApiError } from '@shared/api/errors'
import { controlRelay } from '@shared/api/relay'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mobileToast } from '../ui'
import MobileLayout from './Layout'
import MapPage from './MapPage'

const appSiteDevicesQuery = vi.hoisted(() => vi.fn())

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 3,
  useMe: () => ({ id: 1 }),
}))
const map = vi.hoisted(() => ({
  fitBounds: vi.fn(),
  getZoom: () => 16,
  getPitch: () => 0,
  getBearing: () => 0,
  getContainer: () => ({ clientHeight: 800, clientWidth: 400 }),
  jumpTo: vi.fn(),
  easeTo: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
}))
vi.mock('@shared/map', async () => {
  const { useEffect } = await import('react')
  const actual = await vi.importActual<typeof import('@shared/map')>('@shared/map')
  return {
    ...actual,
    GeoMap: ({
      children,
      mapRef,
      layer,
      pitch,
    }: {
      layer?: string
      pitch?: number
      children: ReactNode
      mapRef?: (instance: typeof map) => void
    }) => {
      useEffect(() => mapRef?.(map), [mapRef])
      return (
        <div data-testid="map" data-layer={layer} data-pitch={pitch}>
          {children}
        </div>
      )
    },
    ClusterLayer: ({ items }: { items: import('@shared/map').ClusterItem[] }) => (
      <>
        {items.map((i) => (
          <button type="button" key={i.id} onClick={i.onClick}>
            {i.title}
          </button>
        ))}
      </>
    ),
  }
})
vi.mock('../api', () => ({
  listDevices: async (_cid: number, { keyword }: { keyword?: string }) => ({
    page: 1,
    pageSize: 20,
    totalCount: devices.current.length,
    records: devices.current.filter((d) => !keyword || d.deviceSn.toLowerCase().includes(keyword)),
  }),
}))
vi.mock('@shared/api/camera', () => ({
  cameraLiveQuery: () => ({
    queryKey: ['camera'],
    queryFn: async () => ({ provider: 'url', url: 'https://example.org/live.mp4' }),
  }),
}))
const fetchRealtime = vi.hoisted(() =>
  vi.fn(async (sn: string) => ({ sensors: [26.5], online: sn !== 'SN9', relays: [1] })),
)
vi.mock('@shared/telemetry/realtime/api', () => ({
  realtimeKey: (_cid: number, sn: string) => ['rt', sn],
  realtimeQuery: (_cid: number, sn: string) => ({
    queryKey: ['rt', sn],
    queryFn: () => fetchRealtime(sn),
  }),
}))
vi.mock('@shared/api/relay', async (orig) => ({
  ...(await orig<typeof import('@shared/api/relay')>()),
  controlRelay: vi.fn(),
  relayLinksQuery: () => ({ queryKey: ['links'], queryFn: async () => [] }),
}))
vi.mock('@shared/api/dict', () => ({
  useDeviceTypes: () => ({
    nameOf: (id: number) => (id === 2 ? '摄像头' : '气象站'),
    byId: new Map([[1, { name: '气象站', iconUrl: '' }]]),
  }),
}))
vi.mock('@shared/api/device', () => ({
  appSiteDevicesQuery: (...args: unknown[]) => appSiteDevicesQuery(...args),
}))

const sites = vi.hoisted(() => ({
  current: [] as {
    id: number
    name: string
    longitude: number | null
    latitude: number | null
    properties: Record<string, unknown>
  }[],
}))
const devices = vi.hoisted(() => ({ current: [] as AppDevice[] }))
const alarmDevices = vi.hoisted(() => ({ current: [] as { deviceSn: string; count: number }[] }))

const spatialBySite = vi.hoisted(() => ({
  current: new Map<number, import('@shared/api/site').SiteSpatial>(),
}))

vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: async () => sites.current }),
  appSiteSpatialQuery: (_cid: number, siteId: number) => ({
    queryKey: ['spatial', siteId],
    queryFn: async () => spatialBySite.current.get(siteId) ?? { siteId, features: [] },
  }),
}))
vi.mock('@shared/api/alarm', () => ({
  unprocessedAlarmCountsQuery: () => ({
    queryKey: ['alarms'],
    queryFn: async () => ({ sites: [{ siteId: 2, count: 1, devices: alarmDevices.current }] }),
  }),
}))

const device = (patch: Partial<AppDevice> & Pick<AppDevice, 'deviceSn' | 'name'>): AppDevice => ({
  companyId: 3,
  coverImage: '',
  createdAt: '2026-01-01T00:00:00Z',
  createdBy: null,
  description: '',
  deviceTypeId: 1,
  latitude: null,
  longitude: null,
  macAddress: '',
  online: true,
  onlineState: 'online',
  readInterval: 60,
  relayChannels: 0,
  relays: [],
  sensorChannels: 0,
  sensors: [],
  simCard: '',
  status: 'active',
  updatedAt: '2026-01-01T00:00:00Z',
  ...patch,
})

const site = (id: number, name: string, longitude: number | null = null, latitude: number | null = null) => ({
  id,
  name,
  longitude,
  latitude,
  properties: {},
})

function HistoryButtons() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        后退
      </button>
      <button type="button" onClick={() => navigate(1)}>
        前进
      </button>
    </>
  )
}

function CurrentUrl() {
  const { pathname, search } = useLocation()
  return <output data-testid="url">{pathname + search}</output>
}

function renderPage(search = '', client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/h5/3/map${search}`]}>
        <MapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  map.easeTo.mockClear()
  map.fitBounds.mockClear()
  sites.current = []
  spatialBySite.current.clear()
  devices.current = []
  alarmDevices.current = []
  appSiteDevicesQuery.mockReset()
})

describe('园区设备地图', () => {
  it('首次加载只展示加载提示，收到读数后再展示传感器', async () => {
    sites.current = [site(2, '东区')]
    devices.current = [
      device({
        deviceSn: 'A',
        name: '水站',
        longitude: 120,
        latitude: 30,
        sensors: [{ channel: 0, label: '水温' }] as AppDevice['sensors'],
      }),
    ]
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['devices', 2], queryFn: async () => devices.current })
    let finish!: (data: { online: boolean; sensors: number[]; relays: number[] }) => void
    fetchRealtime.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /水站/ }))
    expect(screen.getByLabelText('加载中')).toBeInTheDocument()
    expect(screen.queryByText('水温')).toBeNull()
    expect(screen.queryByText('—')).toBeNull()
    finish({ online: true, sensors: [26], relays: [] })
    expect(await screen.findByText('水温')).toBeInTheDocument()
    expect(screen.queryByLabelText('加载中')).toBeNull()
  })

  it('指针捕获失败或拖动被取消后，手柄仍可使用', async () => {
    sites.current = [site(2, '东区')]
    devices.current = [device({ deviceSn: 'A', name: '水站', longitude: 120, latitude: 30 })]
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['devices', 2], queryFn: async () => devices.current })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /水站/ }))
    const grip = screen.getByRole('button', { name: '展开面板' })
    grip.setPointerCapture = vi.fn(() => {
      throw new DOMException('指针失效')
    })
    fireEvent.pointerDown(grip, { pointerId: 1, clientY: 100, isPrimary: true })
    fireEvent.pointerCancel(grip, { pointerId: 1 })
    fireEvent.pointerUp(grip, { pointerId: 1, clientY: 0 })
    expect(grip).toHaveAttribute('aria-expanded', 'false')
    Object.defineProperty(grip, 'setPointerCapture', { value: undefined })
    fireEvent.pointerDown(grip, { pointerId: 2, clientY: 100, isPrimary: true })
    fireEvent.pointerUp(grip, { pointerId: 2, clientY: 0 })
    expect(grip).toHaveAttribute('aria-expanded', 'true')
  })

  it.each([true, false])('按实际底栏预留 GIS 间距，嵌入模式 %s', async (embedded) => {
    const gisCss = readFileSync('src/h5/styles/gis.css', 'utf8')
    vi.stubGlobal('__wxjs_environment', embedded ? 'miniprogram' : '')
    sites.current = [site(2, '东区')]
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['devices', 2], queryFn: async () => [] })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <style>{gisCss}</style>
        <MemoryRouter initialEntries={['/h5/3/map']}>
          <Routes>
            <Route path="/h5/:companyId" element={<MobileLayout />}>
              <Route path="map" element={<MapPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const page = await screen.findByRole('main')
    expect(!!screen.queryByRole('navigation', { name: '主导航' })).toBe(!embedded)
    expect(getComputedStyle(page).getPropertyValue('--gis-bottom')).toContain(embedded ? '16px' : '90px')
  })

  it('历史后退再前进不会重新打开之前的设备', async () => {
    sites.current = [site(2, '东区'), site(3, '西区')]
    devices.current = [device({ deviceSn: 'A', name: '水站', longitude: 120, latitude: 30 })]
    appSiteDevicesQuery.mockImplementation((_cid: number, id: number) => ({
      queryKey: ['devices', id],
      queryFn: async () => (id === 2 ? devices.current : []),
    }))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/h5/3/map?siteId=3', '/h5/3/map?siteId=2']}>
          <HistoryButtons />
          <MapPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /水站/ }))
    expect(screen.getByRole('complementary')).toBeInTheDocument()
    fireEvent.click(screen.getByText('后退'))
    await screen.findByText('暂无设备')
    fireEvent.click(screen.getByText('前进'))
    await screen.findByRole('button', { name: /水站/ })
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('从 GIS 切到我的后，隐藏的地图不写入默认园区参数', async () => {
    sites.current = [site(2, '东区')]
    appSiteDevicesQuery.mockImplementation(() => ({
      queryKey: ['devices', 2],
      queryFn: async () => [],
    }))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/h5/3/map?siteId=2']}>
          <CurrentUrl />
          <Routes>
            <Route path="/h5/:companyId" element={<MobileLayout />}>
              <Route path="map" element={<MapPage />} />
              <Route path="me" element={<div />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('/h5/3/map?siteId=2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '我的' }))
    expect(screen.getByTestId('url').textContent).toBe('/h5/3/me')
  })

  it('切换园区时先显示卫星底图和加载提示，设备返回后保留底图', async () => {
    sites.current = [site(2, '东区'), site(3, '西区', 120, 30)]
    let finish!: (rows: AppDevice[]) => void
    const pending = new Promise<AppDevice[]>((resolve) => {
      finish = resolve
    })
    appSiteDevicesQuery.mockImplementation((_cid: number, id: number) => ({
      queryKey: ['devices', id],
      queryFn: async () => (id === 3 ? pending : []),
    }))
    renderPage()
    await screen.findByText('暂无设备')
    fireEvent.click(screen.getByRole('button', { name: '切换园区：东区' }))
    fireEvent.click(screen.getByRole('option', { name: '西区' }))
    const base = screen.getByTestId('map')
    expect(base).toHaveAttribute('data-layer', 'img')
    expect(screen.getByRole('status')).toHaveTextContent('正在加载设备')
    expect(screen.queryByText('暂无设备')).toBeNull()
    finish([device({ deviceSn: 'W', name: '西区水站', longitude: 120, latitude: 30 })])
    await screen.findByRole('button', { name: /西区水站/ })
    expect(screen.queryByText(/正在加载设备/)).toBeNull()
    expect(screen.getByTestId('map')).toBe(base)
  })

  it('无园区时不加载企业设备', async () => {
    sites.current = []
    renderPage()
    expect(await screen.findByText('暂无园区')).toBeInTheDocument()
    expect(appSiteDevicesQuery).not.toHaveBeenCalled()
  })

  it('地址栏上的园区不存在时不改显示另一座园区', async () => {
    sites.current = [site(2, '东区')]
    devices.current = [device({ deviceSn: 'SN8', name: '东区泵站', longitude: 120.1, latitude: 30.2 })]
    appSiteDevicesQuery.mockImplementation(() => ({
      queryKey: ['devices', 'unused'],
      queryFn: async () => devices.current,
    }))
    renderPage('?siteId=99')
    expect(await screen.findByText('没有这个园区')).toBeInTheDocument()
    const picker = screen.getByRole('button', { name: '切换园区：请选择园区' })
    expect(screen.queryByText('东区泵站')).not.toBeInTheDocument()
    expect(appSiteDevicesQuery).not.toHaveBeenCalled()
    fireEvent.click(picker)
    fireEvent.click(screen.getByRole('option', { name: '东区' }))
    expect(await screen.findByRole('button', { name: /东区泵站/ })).toBeInTheDocument()
  })

  it('从搜索切换到相同坐标的另一台设备时重新定位', async () => {
    sites.current = [site(2, '东区')]
    devices.current = ['A', 'B'].map((sn) => device({ deviceSn: sn, name: `泵站${sn}`, longitude: 120, latitude: 30 }))
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['devices', 2], queryFn: async () => devices.current })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /泵站A/ }))
    expect(map.easeTo).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '搜索设备' }))
    fireEvent.click(await screen.findByText('泵站B', { selector: '.lg-list-name' }))
    expect(screen.getByRole('complementary', { name: '泵站B' })).toBeInTheDocument()
    expect(map.easeTo).toHaveBeenCalledTimes(2)
  })

  it('控制被拒后，仅在设备和实时状态都刷新且恢复可控时解锁', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.now())
    vi.spyOn(mobileToast, 'show').mockImplementation(() => {})
    sites.current = [site(2, '东区')]
    const pump = device({
      deviceSn: 'A',
      name: '泵站',
      longitude: 120,
      latitude: 30,
      relays: [{ channel: 0, label: '泵' }] as AppDevice['relays'],
    })
    devices.current = [pump]
    const client = new QueryClient()
    const fetchDevices = vi.fn(async () => devices.current)
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['app', 3, 'devices', 2], queryFn: fetchDevices })
    renderPage('', client)
    fireEvent.click(await screen.findByRole('button', { name: /泵站/ }))
    const toggle = await screen.findByRole('switch')
    await waitFor(() => expect(toggle).toBeEnabled())
    let finishRefresh!: (rows: AppDevice[]) => void
    const pending = new Promise<AppDevice[]>((resolve) => {
      finishRefresh = resolve
    })
    fetchDevices.mockReturnValueOnce(pending)
    vi.mocked(controlRelay).mockRejectedValueOnce(new ApiError(409, 'DEVICE_DISABLED', '停用'))
    fireEvent.click(toggle)
    await screen.findByText('设备已停用，无法操作')
    client.setQueryData(['app', 3, 'devices', 2], [{ ...pump, name: '水泵站' }])
    await screen.findByRole('complementary', { name: '水泵站' })
    await client.invalidateQueries({ queryKey: ['rt', 'A'] })
    expect(toggle).toBeDisabled()
    finishRefresh([{ ...pump, status: 'inactive' }])
    await screen.findByText('设备已停用')
    expect(toggle).toBeDisabled()
    client.setQueryData(['rt', 'A'], { online: false, relays: [1] })
    client.setQueryData(['app', 3, 'devices', 2], [pump])
    await screen.findByText('设备离线')
    expect(toggle).toBeDisabled()
    await client.invalidateQueries({ queryKey: ['rt', 'A'] })
    await waitFor(() => expect(toggle).toBeEnabled())
  })

  it('标点使用未处理告警数，没有坐标的设备仍可搜索并打开卡片', async () => {
    sites.current = [site(2, '东区', 120, 30)]
    devices.current = [
      device({ deviceSn: 'SN8', name: '东区泵站', longitude: 120.1, latitude: 30.2 }),
      device({ deviceSn: 'SN9', name: '库房', online: false, onlineState: 'offline' }),
    ]
    alarmDevices.current = [{ deviceSn: 'SN8', count: 3 }]
    appSiteDevicesQuery.mockImplementation((_companyId: number, siteId: number, maxPages: number) => ({
      queryKey: ['devices', siteId, maxPages],
      queryFn: async () => devices.current,
    }))
    renderPage('?siteId=2')
    expect(await screen.findByRole('button', { name: '东区泵站 · 3 条未处理告警' })).toBeInTheDocument()
    expect(screen.queryByText('库房')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /离线 0/ }))
    expect(screen.queryByRole('button', { name: /东区泵站/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /告警 1/ }))
    fireEvent.click(screen.getByRole('button', { name: '东区泵站 · 3 条未处理告警' }))
    const drawer = screen.getByRole('complementary', { name: '东区泵站' })
    expect(drawer).not.toHaveTextContent('告警')
    expect(drawer).not.toHaveTextContent('查看设备详情')
    fireEvent.click(screen.getByRole('button', { name: '搜索设备' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sn9' } })
    fireEvent.click(await screen.findByText('库房'))
    expect(await screen.findByRole('complementary', { name: '库房' })).toHaveTextContent('SN9')
  })

  it('切换弹窗跨园区选择设备，未上报的离线设备不显示残缺时间', async () => {
    sites.current = [site(2, '东区'), site(3, '西区')]
    devices.current = [
      device({
        deviceSn: 'SN9',
        name: '库房',
        online: false,
        onlineState: 'offline',
        sensors: [{ channel: 0, label: '水温' }] as AppDevice['sensors'],
      }),
    ]
    appSiteDevicesQuery.mockImplementation((_cid: number, id: number) => ({
      queryKey: ['devices', id],
      queryFn: async () => (id === 3 ? devices.current : []),
    }))
    renderPage('?siteId=2')
    fireEvent.click(await screen.findByRole('button', { name: '搜索设备' }))
    expect(screen.getByRole('dialog', { name: '切换设备' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '园区：东区' }))
    expect(screen.queryByText('全部园区')).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: '西区' }))
    fireEvent.click(await screen.findByText('库房'))
    expect(await screen.findByRole('complementary', { name: '库房' })).toHaveTextContent('SN9')
    expect(appSiteDevicesQuery).toHaveBeenCalledWith(3, 3, 100)
    expect(screen.queryByText(/最后上报/)).toBeNull()
  })

  it('设备都没有坐标、园区也没有中心点时说明原因', async () => {
    sites.current = [site(2, '东区')]
    devices.current = [device({ deviceSn: 'SN9', name: '库房' })]
    appSiteDevicesQuery.mockImplementation((_companyId: number, siteId: number, maxPages: number) => ({
      queryKey: ['devices', siteId, maxPages],
      queryFn: async () => devices.current,
    }))
    renderPage('?siteId=2')
    expect(await screen.findByText('这些设备还没有坐标')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '搜索设备' })).toBeInTheDocument()
  })

  it('默认选中第一个园区，展示只读围栏、读数和继电器，摄像头只展示视频', async () => {
    sites.current = [site(2, '东区'), site(3, '西区')]
    spatialBySite.current.set(2, {
      siteId: 2,
      features: [
        {
          type: 'Feature',
          id: 'a',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [120, 30],
                [121, 30],
                [120, 31],
                [120, 30],
              ],
            ],
          },
          properties: {
            name: '灌溉区',
            kind: 'fence',
            height: 5,
            color: 'cyan',
          },
        },
      ],
    })
    const channels = {
      sensors: [{ channel: 0, label: '水温', unit: '℃', resolution: 0.1 }],
      relays: [{ channel: 0, label: '水泵' }],
    } as unknown as Pick<AppDevice, 'sensors' | 'relays'>
    devices.current = [
      device({
        ...channels,
        online: false,
        onlineState: 'offline',
        name: '水站',
        deviceSn: 'A',
        longitude: 120,
        latitude: 30,
      }),
      device({ ...channels, name: '门口', deviceSn: 'B', longitude: 121, latitude: 31, deviceTypeId: 2 }),
    ]
    appSiteDevicesQuery.mockReturnValue({ queryKey: ['devices', 2], queryFn: async () => devices.current })
    const { container } = renderPage()
    expect(await screen.findByText('灌溉区')).toBeInTheDocument()
    expect(appSiteDevicesQuery).toHaveBeenCalledWith(3, 2, 100)
    fireEvent.click(screen.getByRole('button', { name: '切换园区：东区' }))
    expect(screen.queryByText('全部园区')).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: '东区' }))
    fireEvent.click(screen.getByRole('button', { name: /水站/ }))
    expect(await screen.findByText(/26.5/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('switch')).toBeEnabled())
    const drawer = screen.getByRole('complementary', { name: '水站' })
    expect(drawer.querySelectorAll('.lg-card')).toHaveLength(1)
    expect(screen.getByText('实时数据').closest('.lg-card')).toContainElement(screen.getByRole('switch'))
    expect(screen.getByText('℃')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /门口/ }))
    expect(screen.queryByRole('switch')).toBeNull()
    await waitFor(() => expect(container.querySelector('video')).toHaveAttribute('src', 'https://example.org/live.mp4'))
    expect(container.querySelector<HTMLElement>('.lg-video-box')?.style.marginBottom).toBe('')
    fireEvent.click(screen.getByRole('button', { name: '关闭卡片' }))
    expect(container.querySelector('video')).toBeNull()
  })
})

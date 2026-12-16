import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'
import { deviceTypeColor } from './home/deviceTypeColor'

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 3,
  useMe: () => ({ id: 1 }),
  useCurrentCompany: () => ({
    name: '智慧农业',
    companyId: 3,
    role: 'admin',
    status: 'active',
    expiredAt: null,
    logo: '',
  }),
  useMyCompanies: () => [{ name: '智慧农业', companyId: 3, accessible: true }],
}))
let mockSummary = {
  deviceCount: 100,
  siteCount: 4,
  deviceTypes: [
    { deviceTypeId: 1, count: 60 },
    { deviceTypeId: 2, count: 40 },
  ],
}
vi.mock('@shared/api/device', () => ({
  appSiteSummaryQuery: () => ({ queryKey: ['siteSummary'], queryFn: async () => null }),
  appDeviceSummaryQuery: () => ({
    queryKey: ['stats'],
    queryFn: async () => mockSummary,
  }),
}))
let mockIpWeatherFail = false
let mockIpWeather = { weather: '晴', temperature: 22.4 }
let mockSites: { id: number; name: string; latitude: number; longitude: number }[] = []
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: async () => mockSites }),
  ipWeatherQuery: () => ({
    queryKey: ['common', 'weather', 'ip'],
    queryFn: async () => {
      if (mockIpWeatherFail) throw new Error('weather unavailable')
      return {
        province: '浙江省',
        city: '杭州市',
        district: '西湖区',
        ...mockIpWeather,
        humidity: 58,
        windDirection: '东北风',
        windPower: '3级',
        updateTime: '2026-12-16 14:00',
        fetchedAt: '2026-12-16T06:00:00Z',
        stale: false,
      }
    },
  }),
  weatherQuery: (lat: number, lng: number) => ({
    queryKey: ['common', 'weather', lat, lng],
    queryFn: async () => ({ city: '宁波市', weather: '多云', temperature: 18, humidity: 60 }),
  }),
}))
vi.mock('@shared/api/alarm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/api/alarm')>()),
  scopedUnprocessedCountQuery: () => ({ queryKey: ['count'], queryFn: async () => ({ count: 2, capped: false }) }),
  alarmsQuery: () => ({ queryKey: ['alarms'], queryFn: async () => ({ records: [], hasMore: false }) }),
}))
let mockTypeName: (id: number) => string = (id: number) => (id === 1 ? '气象站' : '土壤站')
vi.mock('@shared/api/dict', () => ({
  useDeviceTypes: () => ({ nameOf: (id: number) => mockTypeName(id) }),
}))
afterEach(() => {
  cleanup()
  mockIpWeatherFail = false
  mockIpWeather = { weather: '晴', temperature: 22.4 }
  mockSites = []
  mockSummary = {
    deviceCount: 100,
    siteCount: 4,
    deviceTypes: [
      { deviceTypeId: 1, count: 60 },
      { deviceTypeId: 2, count: 40 },
    ],
  }
  mockTypeName = (id: number) => (id === 1 ? '气象站' : '土壤站')
})
function setup() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
describe('H5 首页', () => {
  it('显示天气卡片、企业概况与设备类型分布，且只保留企业内告警', async () => {
    setup()
    expect(screen.getAllByText('智慧农业').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('管理员 · 正常 · 长期有效')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '企业资料' })).toBeInTheDocument()
    expect(await screen.findByText('杭州市 · 西湖区')).toBeInTheDocument()
    expect(screen.getByText('22')).toBeInTheDocument()
    expect(screen.getByText('晴')).toBeInTheDocument()
    expect(screen.queryByLabelText('未处理告警')).not.toBeInTheDocument()
    expect(screen.queryByText('越限、离线等异常等待确认处理')).not.toBeInTheDocument()
    expect(await screen.findByText('气象站')).toBeInTheDocument()
    expect(screen.getByText('土壤站')).toBeInTheDocument()
    expect(screen.getByText('气象站').closest('a')?.querySelector('.lg-legend-dot')).toHaveStyle({
      backgroundColor: deviceTypeColor(1),
    })
  })

  it('设备类型超过 5 种时全部直接展示，不折叠', async () => {
    mockSummary = {
      deviceCount: 70,
      siteCount: 4,
      deviceTypes: [1, 2, 3, 4, 5, 6, 7].map((id) => ({ deviceTypeId: id, count: 10 })),
    }
    mockTypeName = (id: number) => `类型${id}`
    setup()
    for (let id = 1; id <= 7; id += 1) {
      expect(await screen.findByText(`类型${id}`)).toBeInTheDocument()
    }
    expect(screen.queryByText(/另外 \d+ 种类型/)).not.toBeInTheDocument()
  })

  it.each([
    { weather: '  ', temperature: 22 },
    { weather: '晴', temperature: Number.NaN },
  ])('IP 天气无效时展示园区天气 %o', async (invalidWeather) => {
    mockIpWeather = invalidWeather
    mockSites = [{ id: 1, name: '测试园区', latitude: 29.9, longitude: 121.5 }]
    setup()
    expect(await screen.findByText('宁波市')).toBeInTheDocument()
    expect(screen.getByText('多云')).toBeInTheDocument()
  })

  it('天气接口失败且无园区时不展示天气卡片', async () => {
    mockIpWeatherFail = true
    setup()
    expect(await screen.findByText('气象站')).toBeInTheDocument()
    expect(screen.queryByLabelText('实时天气')).not.toBeInTheDocument()
  })
})

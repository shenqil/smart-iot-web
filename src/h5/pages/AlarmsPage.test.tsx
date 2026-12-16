import { type AlarmView, fetchAlarmPage } from '@shared/api/alarm'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AlarmsPage from './AlarmsPage'
import MobileLayout from './Layout'

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 3,
  useMe: () => ({ id: 1, nickname: '测试员', username: 'tester' }),
}))
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: async () => [] }),
}))
vi.mock('@shared/api/alarm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/api/alarm')>()
  return {
    ...actual,
    fetchAlarmPage: vi.fn(),
    unprocessedAlarmCountQuery: () => ({ queryKey: ['count'], queryFn: async () => 0 }),
    alarmDetailQuery: (cid: number, id: number) => ({
      queryKey: ['app', cid, 'alarms', 'detail', id],
      queryFn: async () => alarm(id, true, '已处理设备告警'),
    }),
  }
})

const alarm = (id: number, processed: boolean, description: string): AlarmView => ({
  id,
  deviceName: '东区泵站',
  deviceSn: `SN-${id}`,
  type: 'threshold',
  level: 2,
  description,
  processed,
  processedAt: processed ? '2026-12-10T08:30:00Z' : null,
  processorName: processed ? '测试员' : '',
  processRemark: '',
  alarmCount: 1,
  channel: null,
  triggerValue: null,
  peakValue: null,
  ruleId: null,
  scheduleId: null,
  createdAt: '2026-12-10T08:00:00Z',
  lastAlarmAt: '2026-12-10T08:00:00Z',
})

function LocationProbe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/h5/3/alarm-list?processed=false')}>
        查看未处理告警
      </button>
      <output data-testid="location">{`${location.pathname}${location.search}`}</output>
      <button type="button" onClick={() => navigate(-1)}>
        返回上一页
      </button>
    </>
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function setup(initialUrl = '/h5/3/alarms') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <LocationProbe />
        <Routes>
          <Route path="/h5/:companyId/alarms" element={<AlarmsPage />} />
          <Route path="/h5/:companyId/alarm-list" element={<AlarmsPage />} />
          <Route path="/h5/:companyId/alarms/:alarmId" element={<AlarmsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function switchStatus(target: '未处理' | '已处理' | '全部') {
  fireEvent.click(screen.getByRole('button', { name: /^告警状态：/ }))
  fireEvent.click(screen.getByRole('option', { name: target }))
}

describe('告警页状态切换', () => {
  it('GIS 替代告警主导航，告警记录作为二级页面打开', async () => {
    vi.mocked(fetchAlarmPage).mockResolvedValue({ records: [], hasMore: false })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/h5/3/me']}>
          <LocationProbe />
          <Routes>
            <Route path="/h5/:companyId" element={<MobileLayout />}>
              <Route path="me" element={<div />} />
              <Route path="map" element={<div />} />
              <Route path="alarm-list" element={<AlarmsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.queryByRole('button', { name: '告警' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'GIS' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/map')
    fireEvent.click(screen.getByRole('button', { name: '查看未处理告警' }))
    expect(screen.getByRole('button', { name: '告警状态：未处理' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByRole('button', { name: 'GIS' })).toHaveAttribute('aria-current', 'page')
  })

  it('三个状态在内存中切换，不修改或跳转 URL', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'false') return { records: [alarm(1, false, '温度过高')], hasMore: false }
      if (q.processed === 'true') return { records: [alarm(2, true, '压力已恢复')], hasMore: false }
      return { records: [alarm(3, false, '全部告警记录')], hasMore: false }
    })

    setup('/h5/3/alarms')

    expect(await screen.findByText('温度过高')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    switchStatus('已处理')
    expect(await screen.findByText('压力已恢复')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    switchStatus('全部')
    expect(await screen.findByText('全部告警记录')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    switchStatus('未处理')
    expect(await screen.findByText('温度过高')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    await waitFor(() => {
      expect(vi.mocked(fetchAlarmPage).mock.calls.map(([, q]) => q.processed)).toEqual(['false', 'true', undefined])
    })
  })

  it('带初始查询参数进入时切换状态仍保持原 URL 且筛选不重置当前状态', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(10, true, '已处理设备告警')], hasMore: false }
      return { records: [alarm(11, false, '未处理设备告警')], hasMore: false }
    })

    setup('/h5/3/alarms?deviceSn=SN-8&processed=false')

    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()

    switchStatus('已处理')
    expect(await screen.findByText('已处理设备告警')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms?deviceSn=SN-8&processed=false')

    fireEvent.click(screen.getByRole('button', { name: '筛选告警' }))
    fireEvent.click(screen.getByRole('button', { name: '紧急' }))

    await waitFor(() => {
      const lastQuery = vi.mocked(fetchAlarmPage).mock.calls.at(-1)?.[1]
      expect(lastQuery).toMatchObject({ deviceSn: 'SN-8', level: 1, processed: 'true' })
    })
  })

  it('进入告警详情再返回时默认选中未处理', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(10, true, '已处理设备告警')], hasMore: false }
      return { records: [alarm(11, false, '未处理设备告警')], hasMore: false }
    })

    setup('/h5/3/alarms?deviceId=8')

    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()

    switchStatus('已处理')
    expect(await screen.findByText('已处理设备告警')).toBeInTheDocument()

    fireEvent.click(screen.getByText('已处理设备告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms/10')

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms?deviceId=8')
    expect(screen.getByRole('button', { name: '告警状态：未处理' })).toBeInTheDocument()
  })

  it('旧链接携带 processed=true 时初始选中已处理且进详情返回后仍保留', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(20, true, '已处理历史告警')], hasMore: false }
      return { records: [alarm(21, false, '未处理告警')], hasMore: false }
    })

    setup('/h5/3/alarms?processed=true')

    expect(await screen.findByText('已处理历史告警')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：已处理' })).toBeInTheDocument()

    fireEvent.click(screen.getByText('已处理历史告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('已处理历史告警')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：已处理' })).toBeInTheDocument()
  })

  it('旧链接携带 processed=all 时初始选中全部且进详情返回后仍保留', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === undefined) return { records: [alarm(30, false, '全部历史告警')], hasMore: false }
      return { records: [alarm(31, false, '仅未处理告警')], hasMore: false }
    })

    setup('/h5/3/alarms?processed=all')

    expect(await screen.findByText('全部历史告警')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：全部' })).toBeInTheDocument()
    expect(vi.mocked(fetchAlarmPage).mock.calls.at(-1)?.[1]?.processed).toBeUndefined()

    fireEvent.click(screen.getByText('全部历史告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('全部历史告警')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：全部' })).toBeInTheDocument()
  })

  it('二级告警列表路由直接展示单行合并搜索栏，向上滚动融入顶部栏并可切换状态', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === undefined) return { records: [alarm(61, false, '全部告警项')], hasMore: false }
      return { records: [alarm(60, false, '未处理告警项')], hasMore: false }
    })

    setup('/h5/3/alarm-list?processed=false')
    expect(await screen.findByText('未处理告警项')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '返回' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：未处理' }).closest('.lg-searchbar')).toBeInTheDocument()

    const topbar = document.querySelector('.lg-topbar') as HTMLElement
    const searchSlot = document.querySelector('.lg-page-search-slot') as HTMLElement
    const makeRect = (top: number, height: number): DOMRect => ({
      top,
      bottom: top + height,
      left: 0,
      right: 360,
      width: 360,
      height,
      x: 0,
      y: top,
      toJSON: () => ({}),
    })
    vi.spyOn(topbar, 'getBoundingClientRect').mockReturnValue(makeRect(10, 52))
    vi.spyOn(searchSlot, 'getBoundingClientRect').mockReturnValue(makeRect(10, 46))
    fireEvent.scroll(window)

    const trigger = screen.getByRole('button', { name: '告警状态：未处理' })
    expect(trigger.closest('.lg-topbar')).toBe(topbar)
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('option', { name: '全部' }))

    expect(await screen.findByText('全部告警项')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '告警状态：全部' })).toBeInTheDocument()
  })
})

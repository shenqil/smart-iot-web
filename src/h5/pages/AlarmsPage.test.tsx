import { type AlarmView, fetchAlarmPage } from '@shared/api/alarm'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConfigProvider } from 'antd-mobile'
import zhCN from 'antd-mobile/es/locales/zh-CN'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AlarmsPage from './AlarmsPage'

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
    alarmDetailQuery: (cid: number, id: number) => ({
      queryKey: ['app', cid, 'alarms', 'detail', id],
      queryFn: async () => alarm(id, true, '已处理设备告警'),
    }),
  }
})

const alarm = (id: number, processed: boolean, description: string): AlarmView => ({
  id,
  deviceId: 8,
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
      <ConfigProvider locale={zhCN}>
        <MemoryRouter initialEntries={[initialUrl]}>
          <LocationProbe />
          <Routes>
            <Route path="/h5/:companyId/alarms" element={<AlarmsPage />} />
            <Route path="/h5/:companyId/alarms/:alarmId" element={<AlarmsPage />} />
          </Routes>
        </MemoryRouter>
      </ConfigProvider>
    </QueryClientProvider>,
  )
}

describe('告警页 Tab 切换', () => {
  it('三个 Tab 在内存中切换，不修改或跳转 URL', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'false') return { records: [alarm(1, false, '温度过高')], hasMore: false }
      if (q.processed === 'true') return { records: [alarm(2, true, '压力已恢复')], hasMore: false }
      return { records: [alarm(3, false, '全部告警记录')], hasMore: false }
    })

    setup('/h5/3/alarms')

    expect(await screen.findByText('温度过高')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    fireEvent.click(screen.getByText('已处理'))
    expect(await screen.findByText('压力已恢复')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    fireEvent.click(screen.getByText('全部'))
    expect(await screen.findByText('全部告警记录')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    fireEvent.click(screen.getByText('未处理'))
    expect(await screen.findByText('温度过高')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms')

    await waitFor(() => {
      expect(vi.mocked(fetchAlarmPage).mock.calls.map(([, q]) => q.processed)).toEqual([
        'false',
        'true',
        undefined,
        'false',
      ])
    })
  })

  it('带初始查询参数进入时切换 Tab 仍保持原 URL 且筛选不重置当前 Tab', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(10, true, '已处理设备告警')], hasMore: false }
      return { records: [alarm(11, false, '未处理设备告警')], hasMore: false }
    })

    setup('/h5/3/alarms?deviceId=8&processed=false')

    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()

    fireEvent.click(screen.getByText('已处理'))
    expect(await screen.findByText('已处理设备告警')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms?deviceId=8&processed=false')

    fireEvent.click(screen.getByRole('button', { name: '筛选告警' }))
    fireEvent.click(screen.getByRole('button', { name: '紧急' }))

    await waitFor(() => {
      const lastQuery = vi.mocked(fetchAlarmPage).mock.calls.at(-1)?.[1]
      expect(lastQuery).toMatchObject({ deviceId: 8, level: 1, processed: 'true' })
    })
  })

  it('进入告警详情再返回时默认选中第一个 Tab', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(10, true, '已处理设备告警')], hasMore: false }
      return { records: [alarm(11, false, '未处理设备告警')], hasMore: false }
    })

    setup('/h5/3/alarms?deviceId=8')

    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()

    fireEvent.click(screen.getByText('已处理'))
    expect(await screen.findByText('已处理设备告警')).toBeInTheDocument()

    fireEvent.click(screen.getByText('已处理设备告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms/10')

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('未处理设备告警')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/h5/3/alarms?deviceId=8')
    expect(screen.getByRole('tab', { name: '未处理' })).toHaveAttribute('aria-selected', 'true')
  })

  it('旧链接携带 processed=true 时初始选中已处理 Tab 且进详情返回后仍保留', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === 'true') return { records: [alarm(20, true, '已处理历史告警')], hasMore: false }
      return { records: [alarm(21, false, '未处理告警')], hasMore: false }
    })

    setup('/h5/3/alarms?processed=true')

    expect(await screen.findByText('已处理历史告警')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '已处理' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByText('已处理历史告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('已处理历史告警')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '已处理' })).toHaveAttribute('aria-selected', 'true')
  })

  it('旧链接携带 processed=all 时初始选中全部 Tab 且进详情返回后仍保留', async () => {
    vi.mocked(fetchAlarmPage).mockImplementation(async (_cid, q) => {
      if (q.processed === undefined) return { records: [alarm(30, false, '全部历史告警')], hasMore: false }
      return { records: [alarm(31, false, '仅未处理告警')], hasMore: false }
    })

    setup('/h5/3/alarms?processed=all')

    expect(await screen.findByText('全部历史告警')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '全部' })).toHaveAttribute('aria-selected', 'true')
    expect(vi.mocked(fetchAlarmPage).mock.calls.at(-1)?.[1]?.processed).toBeUndefined()

    fireEvent.click(screen.getByText('全部历史告警'))
    expect(await screen.findByText('告警详情')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    expect(await screen.findByText('全部历史告警')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '全部' })).toHaveAttribute('aria-selected', 'true')
  })
})

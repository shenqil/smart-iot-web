import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DevicesPage from './DevicesPage'

const { loadSites, listDevices } = vi.hoisted(() => ({
  loadSites: vi.fn(),
  listDevices: vi.fn(),
}))

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 1,
  useMe: () => ({ id: 9 }),
}))
vi.mock('@shared/api/dict', () => ({
  useDeviceTypes: () => ({
    list: [{ id: 1, name: '传感器' }],
    nameOf: (id?: number) => (id === 1 ? '传感器' : '未知'),
  }),
}))
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: () => loadSites() }),
}))
vi.mock('../api', () => ({ listDevices }))
vi.mock('@shared/telemetry/realtime/api', () => ({
  realtimeQuery: () => ({ queryKey: ['realtime'], queryFn: () => Promise.resolve({ online: true, sensors: [] }) }),
}))

afterEach(() => {
  cleanup()
  loadSites.mockReset()
  listDevices.mockReset()
})

function renderDevicesPage(initialEntry = '/h5/1/devices') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/h5/:companyId/devices', element: <DevicesPage /> }], {
    initialEntries: [initialEntry],
  })
  return {
    router,
    ...render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  }
}

describe('设备列表页', () => {
  it('左侧展示园区列表，点击园区联动右侧设备列表且不高亮筛选按钮', async () => {
    loadSites.mockResolvedValue([
      { id: 10, name: '东区' },
      { id: 20, name: '西区' },
    ])
    listDevices.mockImplementation(async (_cid, query) => {
      if (query.siteId === 20) {
        return {
          records: [
            {
              id: 2,
              name: '西区水泵',
              deviceSn: 'W001',
              deviceTypeId: 1,
              online: true,
              status: 'active',
              sensors: [],
              relays: [],
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
        }
      }
      return {
        records: [
          {
            id: 1,
            name: '东区水泵',
            deviceSn: 'E001',
            deviceTypeId: 1,
            online: true,
            status: 'active',
            sensors: [],
            relays: [],
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      }
    })

    const { router } = renderDevicesPage()
    expect(await screen.findByText('东区水泵')).toBeInTheDocument()
    expect(screen.getByRole('tablist', { name: '园区' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '全部' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByRole('tab', { name: '西区' }))
    expect(await screen.findByText('西区水泵')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '西区' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByPlaceholderText('搜索「西区」设备')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?siteId=20')
    expect(screen.getByRole('button', { name: '筛选设备' })).not.toHaveClass('is-active')
  })

  it('筛选弹窗去掉园区筛选项，清除筛选时保留当前选中的园区', async () => {
    loadSites.mockResolvedValue([
      { id: 10, name: '东区' },
      { id: 20, name: '西区' },
    ])
    listDevices.mockResolvedValue({
      records: [
        {
          id: 2,
          name: '西区水泵',
          deviceSn: 'W001',
          deviceTypeId: 1,
          online: true,
          status: 'active',
          sensors: [],
          relays: [],
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    })

    const { router } = renderDevicesPage('/h5/1/devices?siteId=20')
    expect(await screen.findByText('西区水泵')).toBeInTheDocument()

    const filterBtn = screen.getByRole('button', { name: '筛选设备' })
    fireEvent.click(filterBtn)

    expect(screen.getByRole('group', { name: '类型' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '告警' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '园区' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '有未处理告警' }))
    await waitFor(() => {
      expect(filterBtn).toHaveClass('is-active')
    })

    fireEvent.click(screen.getByRole('button', { name: '关闭筛选' }))
    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?siteId=20')
    })
    expect(filterBtn).not.toHaveClass('is-active')
  })

  it('没有园区时隐藏左侧园区栏并正常展示全部设备', async () => {
    loadSites.mockResolvedValue([])
    listDevices.mockResolvedValue({
      records: [
        {
          id: 9,
          name: '未分组水泵',
          deviceSn: 'U009',
          deviceTypeId: 1,
          online: true,
          status: 'active',
          sensors: [],
          relays: [],
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    })

    renderDevicesPage()
    expect(await screen.findByText('未分组水泵')).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: '园区' })).not.toBeInTheDocument()
  })

  it('园区列表为空且 URL 带有 siteId 时仍允许清除园区筛选', async () => {
    loadSites.mockResolvedValue([])
    listDevices.mockImplementation(async (_cid, query) => {
      if (query.siteId === 20) {
        return { records: [], page: 1, pageSize: 20, totalCount: 0 }
      }
      return {
        records: [
          {
            id: 9,
            name: '未分组水泵',
            deviceSn: 'U009',
            deviceTypeId: 1,
            online: true,
            status: 'active',
            sensors: [],
            relays: [],
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      }
    })

    const { router } = renderDevicesPage('/h5/1/devices?siteId=20')
    expect(await screen.findByRole('button', { name: '清除筛选' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: '园区' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '筛选设备' })).not.toHaveClass('is-active')

    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(await screen.findByText('未分组水泵')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('切换园区时将选中园区滚入侧栏可视区并重置页面滚动位置', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    loadSites.mockResolvedValue([
      { id: 10, name: '东区' },
      { id: 20, name: '西区' },
    ])
    listDevices.mockResolvedValue({
      records: [
        {
          id: 1,
          name: '东区水泵',
          deviceSn: 'E001',
          deviceTypeId: 1,
          online: true,
          status: 'active',
          sensors: [],
          relays: [],
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    })

    try {
      renderDevicesPage()
      expect(await screen.findByText('东区水泵')).toBeInTheDocument()

      const main = screen.getByRole('main')
      const sidebar = screen.getByRole('tablist', { name: '园区' })
      const westTab = screen.getByRole('tab', { name: '西区' })
      vi.spyOn(sidebar, 'getBoundingClientRect').mockReturnValue({
        top: 100,
        bottom: 300,
        left: 0,
        right: 104,
        width: 104,
        height: 200,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      })
      vi.spyOn(westTab, 'getBoundingClientRect').mockReturnValue({
        top: 280,
        bottom: 340,
        left: 0,
        right: 104,
        width: 104,
        height: 60,
        x: 0,
        y: 280,
        toJSON: () => ({}),
      })

      main.scrollTop = 420
      fireEvent.scroll(main)
      scrollTo.mockClear()

      fireEvent.click(westTab)
      await waitFor(() => {
        expect(westTab).toHaveAttribute('aria-selected', 'true')
        expect(sidebar.scrollTop).toBe(40)
        expect(scrollTo).toHaveBeenCalledWith(0, 0)
      })

      main.scrollTop = 360
      fireEvent.scroll(main)
      fireEvent.click(screen.getByRole('tab', { name: '东区' }))
      await waitFor(() => {
        expect(screen.getByRole('tab', { name: '东区' })).toHaveAttribute('aria-selected', 'true')
      })

      scrollTo.mockClear()
      fireEvent.click(westTab)
      await waitFor(() => {
        expect(westTab).toHaveAttribute('aria-selected', 'true')
        expect(main.scrollTop).toBe(0)
        expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
      })
    } finally {
      scrollTo.mockRestore()
    }
  })
})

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
  const router = createMemoryRouter(
    [
      { path: '/h5/:companyId/devices', element: <DevicesPage /> },
      { path: '/h5/:companyId/device-list', element: <DevicesPage /> },
    ],
    {
      initialEntries: [initialEntry],
    },
  )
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
  it('搜索栏右侧展示园区切换，选择园区联动设备列表且不高亮筛选按钮', async () => {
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
    const siteTrigger = screen.getByRole('button', { name: '园区：全部园区' })
    expect(siteTrigger.closest('.lg-searchbar')).toBeInTheDocument()

    fireEvent.click(siteTrigger)
    fireEvent.click(screen.getByRole('option', { name: '西区' }))
    expect(await screen.findByText('西区水泵')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '园区：西区' })).toBeInTheDocument()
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

    expect(screen.getByRole('group', { name: '设备类型' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '告警状态' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '园区' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '有未处理告警' }))
    await waitFor(() => {
      expect(filterBtn.querySelector('.lg-filter-dot')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: '关闭筛选设备' }))
    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?siteId=20')
    })
    expect(filterBtn.querySelector('.lg-filter-dot')).not.toBeInTheDocument()
  })

  it('没有园区时隐藏园区切换按钮并正常展示全部设备', async () => {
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
    expect(screen.queryByRole('button', { name: /^园区：/ })).not.toBeInTheDocument()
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
    expect(screen.queryByRole('button', { name: /^园区：/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '筛选设备' })).not.toHaveClass('is-active')

    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(await screen.findByText('未分组水泵')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('切换园区时重置页面滚动位置', async () => {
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

      fireEvent.click(screen.getByRole('button', { name: '园区：全部园区' }))
      fireEvent.click(screen.getByRole('option', { name: '西区' }))
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '园区：西区' })).toBeInTheDocument()
        expect(scrollTo).toHaveBeenCalledWith(0, 0)
      })

      fireEvent.click(screen.getByRole('button', { name: '园区：西区' }))
      fireEvent.click(screen.getByRole('option', { name: '东区' }))
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '园区：东区' })).toBeInTheDocument()
      })

      scrollTo.mockClear()
      fireEvent.click(screen.getByRole('button', { name: '园区：东区' }))
      fireEvent.click(screen.getByRole('option', { name: '西区' }))
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '园区：西区' })).toBeInTheDocument()
        expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
      })
    } finally {
      scrollTo.mockRestore()
    }
  })

  it('二级设备列表路由渲染通用顶部栏并在右侧提供园区切换', async () => {
    loadSites.mockResolvedValue([{ id: 10, name: '东区' }])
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

    const { container } = renderDevicesPage('/h5/1/device-list?siteId=10')
    expect(await screen.findByText('东区水泵')).toBeInTheDocument()
    expect(container.querySelector('.lg-topbar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '返回' })).toBeInTheDocument()
    expect(container.querySelector('.lg-page-search-slot')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '园区：东区' }).closest('.lg-searchbar')).toBeInTheDocument()
  })
})

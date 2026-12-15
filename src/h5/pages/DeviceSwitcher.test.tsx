import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeviceSwitcher } from './DeviceSwitcher'

const { loadSites, listDevices } = vi.hoisted(() => ({
  loadSites: vi.fn(),
  listDevices: vi.fn(),
}))

vi.mock('@/hooks/session', () => ({ useCompanyId: () => 1 }))
vi.mock('@shared/api/dict', () => ({ useDeviceTypes: () => ({ nameOf: () => '传感器' }) }))
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: () => loadSites() }),
}))
vi.mock('../api', () => ({ listDevices }))

afterEach(() => {
  cleanup()
  loadSites.mockReset()
  listDevices.mockReset()
})

function renderSwitcher(siteId?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<DeviceSwitcher open close={() => {}} currentSn="E001" siteId={siteId} />, { wrapper })
}

describe('切换设备', () => {
  it('没有园区时仍可查询并列出企业全部设备', async () => {
    loadSites.mockResolvedValue([])
    listDevices.mockResolvedValue({
      records: [{ id: 9, name: '未分组水泵', deviceSn: 'U009', deviceTypeId: 1, online: true }],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    })
    renderSwitcher()
    expect(await screen.findByText('未分组水泵')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^园区：/ })).not.toBeInTheDocument()
    expect(listDevices).toHaveBeenCalledWith(
      1,
      { siteId: undefined, keyword: undefined, page: 1, pageSize: 20 },
      expect.anything(),
    )
  })

  it('园区加载失败时可以重试', async () => {
    loadSites.mockRejectedValue(new Error('园区加载失败'))
    renderSwitcher()
    expect(await screen.findByRole('alert')).toHaveTextContent('园区加载失败')
    expect(screen.queryByRole('status', { name: '加载中' })).not.toBeInTheDocument()
    expect(listDevices).not.toHaveBeenCalled()
  })

  it('搜索框右侧切换园区时联动搜索框占位与设备列表', async () => {
    loadSites.mockResolvedValue([
      { id: 10, name: '东区' },
      { id: 20, name: '西区' },
    ])
    listDevices.mockImplementation(async (_cid, query) => {
      if (query.siteId === 20) {
        return {
          records: [{ id: 2, name: '西区水泵', deviceSn: 'W001', deviceTypeId: 1, online: true }],
          page: 1,
          pageSize: 20,
          totalCount: 1,
        }
      }
      return {
        records: [{ id: 1, name: '东区水泵', deviceSn: 'E001', deviceTypeId: 1, online: true }],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      }
    })

    renderSwitcher(10)
    expect(await screen.findByText('东区水泵')).toBeInTheDocument()
    const input = screen.getByPlaceholderText('搜索「东区」设备')
    fireEvent.change(input, { target: { value: 'E001' } })
    expect(input).toHaveValue('E001')

    const siteBtn = screen.getByRole('button', { name: '园区：东区' })
    expect(siteBtn.closest('.lg-searchbar')).toBeInTheDocument()
    fireEvent.click(siteBtn)
    fireEvent.click(screen.getByRole('option', { name: '西区' }))
    expect(await screen.findByText('西区水泵')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('搜索「西区」设备')).toHaveValue('')
    await waitFor(() => {
      expect(listDevices).toHaveBeenCalledWith(
        1,
        { siteId: 20, keyword: undefined, page: 1, pageSize: 20 },
        expect.anything(),
      )
    })
  })
})

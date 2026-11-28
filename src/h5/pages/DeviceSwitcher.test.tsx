import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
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

function renderSwitcher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<DeviceSwitcher open close={() => {}} currentId={1} />, { wrapper })
}

describe('切换设备', () => {
  it('没有园区时显示空状态，不转圈', async () => {
    loadSites.mockResolvedValue([])
    renderSwitcher()
    expect(await screen.findByText('没有园区')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: '加载中' })).not.toBeInTheDocument()
    expect(listDevices).not.toHaveBeenCalled()
  })

  it('园区加载失败时可以重试', async () => {
    loadSites.mockRejectedValue(new Error('园区加载失败'))
    renderSwitcher()
    expect(await screen.findByRole('alert')).toHaveTextContent('园区加载失败')
    expect(screen.queryByRole('status', { name: '加载中' })).not.toBeInTheDocument()
    expect(listDevices).not.toHaveBeenCalled()
  })
})

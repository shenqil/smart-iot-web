import { fetchOperationsPage, type RelayOp } from '@shared/api/relay'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { ConfigProvider } from 'antd-mobile'
import zhCN from 'antd-mobile/es/locales/zh-CN'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OperationsPage from './OperationsPage'

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 3,
  useMe: () => ({ id: 1 }),
}))
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: async () => [] }),
}))
vi.mock('@shared/api/relay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/api/relay')>()
  return { ...actual, fetchOperationsPage: vi.fn() }
})

const record = (id: number, sn: string): RelayOp => ({
  id,
  deviceId: 7,
  deviceName: '水泵',
  deviceSn: sn,
  channel: 1,
  source: 'manual',
  sourceId: null,
  targetState: 1,
  status: 'success',
  actualState: 1,
  durationMs: 1200,
  finishedAt: '2026-11-30T02:00:01Z',
  operatorName: '张三',
  createdAt: '2026-11-30T02:00:00Z',
  errorMessage: '',
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ConfigProvider locale={zhCN}>
        <MemoryRouter initialEntries={['/h5/3/operations']}>{children}</MemoryRouter>
      </ConfigProvider>
    </QueryClientProvider>
  )
  render(<OperationsPage />, { wrapper: view })
}

describe('操作记录', () => {
  it('滚到底接着加载，不显示上一页和下一页', async () => {
    const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get() {
        return this.parentElement
      },
    })
    vi.mocked(fetchOperationsPage).mockImplementation(async (_cid, q) => {
      if (!q.cursor) return { records: [record(1, 'A001')], hasMore: true, nextCursor: '1' }
      return { records: [record(2, 'A002')], hasMore: false }
    })
    try {
      setup()
      expect(await screen.findByText('SN A001')).toBeInTheDocument()
      expect(await screen.findByText('SN A002')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '下一页' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '上一页' })).not.toBeInTheDocument()
      expect(screen.getByText('没有更多了')).toBeInTheDocument()
      const filterBtn = screen.getByRole('button', { name: '筛选记录' })
      expect(filterBtn.closest('.h5-search-row')).toBeInTheDocument()
      expect(filterBtn.closest('.adm-nav-bar')).not.toBeInTheDocument()
      expect(fetchOperationsPage).toHaveBeenCalledTimes(2)
      expect(vi.mocked(fetchOperationsPage).mock.calls[0]?.[1].cursor).toBeUndefined()
      expect(vi.mocked(fetchOperationsPage).mock.calls[1]?.[1].cursor).toBe('1')
    } finally {
      if (offsetParent) Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetParent)
      else Reflect.deleteProperty(HTMLElement.prototype, 'offsetParent')
    }
  })
})

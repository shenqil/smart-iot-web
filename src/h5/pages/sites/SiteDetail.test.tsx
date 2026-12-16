import type { SiteView } from '@shared/api/site'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SiteDetail } from './SiteDetail'

const summaryQuery = vi.hoisted(() => vi.fn())
const sites = vi.hoisted(() => ({ current: [] as SiteView[] }))

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 3,
  useMe: () => ({ id: 1 }),
}))
vi.mock('@shared/api/device', () => ({
  appSiteSummaryQuery: (...args: unknown[]) => summaryQuery(...args),
}))
vi.mock('@shared/api/site', () => ({
  appSitesQuery: () => ({ queryKey: ['sites'], queryFn: async () => sites.current }),
  weatherQuery: () => ({ queryKey: ['weather'], queryFn: async () => null }),
}))
vi.mock('@shared/api/alarm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/api/alarm')>()
  return {
    ...actual,
    scopedUnprocessedCountQuery: () => ({
      queryKey: ['count'],
      queryFn: async () => ({ count: 4, capped: false }),
    }),
    alarmsQuery: () => ({ queryKey: ['alarms'], queryFn: async () => ({ records: [], hasMore: false }) }),
  }
})

function site(patch: Partial<SiteView> & Pick<SiteView, 'id' | 'name'>): SiteView {
  return {
    address: '1号',
    city: '杭州',
    companyId: 3,
    coverImage: '',
    createdAt: '2026-01-01T00:00:00Z',
    description: '',
    district: '西湖',
    images: [],
    latitude: null,
    longitude: null,
    properties: {},
    province: '浙江',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00Z',
    ...patch,
  }
}

function renderDetail(id: number) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SiteDetail id={id} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  sites.current = []
  summaryQuery.mockReset()
})

describe('园区详情', () => {
  it('头部使用封面图，相册去掉同一张', async () => {
    sites.current = [
      site({
        id: 2,
        name: '东区',
        coverImage: 'https://cdn.example/cover.jpg',
        images: ['https://cdn.example/gallery.jpg', 'https://cdn.example/cover.jpg'],
        description: '靠山',
      }),
    ]
    summaryQuery.mockImplementation(() => ({
      queryKey: ['summary'],
      queryFn: async () => ({ deviceCount: 6 }),
    }))
    const { container } = renderDetail(2)
    expect(await screen.findByRole('link', { name: /设备总数/ })).toHaveAttribute('href', '/h5/3/device-list?siteId=2')
    expect(screen.getByRole('link', { name: /待处理告警/ })).toHaveAttribute(
      'href',
      '/h5/3/alarm-list?siteId=2&processed=false',
    )
    expect(screen.queryByText('设备分布')).not.toBeInTheDocument()
    expect(screen.queryByText('园区设备')).not.toBeInTheDocument()
    expect(screen.queryByText('园区告警')).not.toBeInTheDocument()
    expect(container.querySelector('.lg-park-hero img')).toHaveAttribute('src', 'https://cdn.example/cover.jpg')
    expect(screen.getAllByRole('img', { name: '东区园区照片' }).map((img) => img.getAttribute('src'))).toEqual([
      'https://cdn.example/gallery.jpg',
    ])
  })

  it('没有封面图时用相册第一张，且不再重复展示', async () => {
    sites.current = [
      site({
        id: 2,
        name: '东区',
        images: ['https://cdn.example/first.jpg', 'https://cdn.example/second.jpg'],
      }),
    ]
    summaryQuery.mockImplementation(() => ({
      queryKey: ['summary'],
      queryFn: async () => ({ deviceCount: 1 }),
    }))
    const { container } = renderDetail(2)
    expect(await screen.findByRole('heading', { name: '东区' })).toBeInTheDocument()
    expect(container.querySelector('.lg-park-hero img')).toHaveAttribute('src', 'https://cdn.example/first.jpg')
    expect(screen.getAllByRole('img', { name: '东区园区照片' }).map((img) => img.getAttribute('src'))).toEqual([
      'https://cdn.example/second.jpg',
    ])
  })

  it('园区不存在时不请求概况', async () => {
    sites.current = [site({ id: 2, name: '东区' })]
    renderDetail(99)
    expect(await screen.findByText('园区不存在或已无权访问')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '重新选择园区' })).toHaveAttribute('href', '/h5/3/sites')
    expect(summaryQuery).not.toHaveBeenCalled()
  })

  it('概况失败时仍可进入设备和告警', async () => {
    sites.current = [site({ id: 2, name: '东区' })]
    let calls = 0
    summaryQuery.mockImplementation(() => ({
      queryKey: ['summary', 'fail'],
      queryFn: async () => {
        calls += 1
        throw new Error('概况失败')
      },
    }))
    renderDetail(2)
    fireEvent.click(await screen.findByRole('button', { name: '重新加载' }))
    expect(calls).toBe(2)
    expect(screen.getByRole('link', { name: /设备总数/ })).toHaveAttribute('href', '/h5/3/device-list?siteId=2')
    expect(screen.getByRole('link', { name: /待处理告警/ })).toHaveAttribute(
      'href',
      '/h5/3/alarm-list?siteId=2&processed=false',
    )
  })
})

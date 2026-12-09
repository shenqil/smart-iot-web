import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearMiniProgramEmbed, markMiniProgramEmbed } from '@/shared/miniprogram'
import AccountPages from './AccountPages'

const resetCompanyCache = vi.fn()

vi.mock('@shared/queryClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/queryClient')>()
  return { ...actual, resetCompanyCache: (...args: unknown[]) => resetCompanyCache(...args) }
})

vi.mock('@/hooks/session', () => ({
  useCompanyId: () => 1,
  useMe: () => ({ id: 1, nickname: '管理员', username: 'admin', phone: '', avatar: '' }),
  useCurrentCompany: () => ({
    companyId: 1,
    name: '武汉某某科技公司',
    role: 'admin',
    status: 'active',
    accessible: true,
    manageable: true,
    expiredAt: null,
    joinedAt: '2026-11-15T00:00:00+08:00',
    logo: '',
  }),
  useMyCompanies: () => [
    {
      companyId: 1,
      name: '武汉某某科技公司',
      role: 'admin',
      status: 'active',
      accessible: true,
      manageable: true,
      expiredAt: null,
      joinedAt: '2026-11-15T00:00:00+08:00',
      logo: '',
    },
    {
      companyId: 2,
      name: '华东水务',
      role: 'user',
      status: 'active',
      accessible: true,
      manageable: false,
      expiredAt: null,
      joinedAt: '2026-01-02T00:00:00+08:00',
      logo: '',
    },
    {
      companyId: 3,
      name: '停用企业',
      role: 'user',
      status: 'inactive',
      accessible: false,
      manageable: false,
      expiredAt: null,
      joinedAt: '2026-01-03T00:00:00+08:00',
      logo: '',
    },
  ],
}))

afterEach(() => {
  cleanup()
  clearMiniProgramEmbed()
  resetCompanyCache.mockClear()
})

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/h5/1/me']}>
        <Routes>
          <Route path="/h5/:companyId/me" element={<AccountPages />} />
          <Route path="/h5/:companyId/home" element={<div>企业首页</div>} />
          <Route path="/h5/:companyId/password" element={<div>密码页</div>} />
          <Route path="/h5/:companyId/company-info" element={<div>企业资料页</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('H5 我的', () => {
  it('从企业列表进入其他企业，并停在不可进入的企业', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: '切换企业' }))
    expect(screen.getByRole('button', { name: /停用企业/ })).toBeDisabled()
    expect(screen.queryByText('当前账号没有其他可进入的企业')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { current: true }))
    expect(screen.queryByText('企业首页')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /华东水务/ }))
    expect(await screen.findByText('企业首页')).toBeInTheDocument()
    await waitFor(() => expect(resetCompanyCache).toHaveBeenCalledWith('app', 2))
  })

  it('点击企业打开资料，修改密码在个人资料旁', async () => {
    const user = userEvent.setup()
    setup()
    expect(screen.getByRole('link', { name: '编辑资料' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: '修改密码' }))
    expect(await screen.findByText('密码页')).toBeInTheDocument()
  })

  it('点击企业名称进入企业资料', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('link', { name: /武汉某某科技公司/ }))
    expect(await screen.findByText('企业资料页')).toBeInTheDocument()
  })

  it('小程序内嵌模式隐藏修改密码和退出登录，且禁止直接访问改密页', () => {
    markMiniProgramEmbed()
    setup()
    expect(screen.queryByRole('link', { name: '修改密码' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '退出登录' })).not.toBeInTheDocument()

    cleanup()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/h5/1/password']}>
          <Routes>
            <Route path="/h5/:companyId/password" element={<AccountPages />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('暂不支持在此修改密码')).toBeInTheDocument()
    expect(screen.queryByLabelText('当前密码')).not.toBeInTheDocument()
  })
})

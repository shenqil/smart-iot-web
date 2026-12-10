import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearMiniProgramEmbed, markMiniProgramEmbed } from '@/shared/miniprogram'
import { Page } from './Page'

vi.mock('@/hooks/session', () => ({ useCompanyId: () => 3, useMe: () => ({ id: 1 }) }))
afterEach(() => {
  cleanup()
  clearMiniProgramEmbed()
  vi.unstubAllGlobals()
})
describe('页面外壳', () => {
  it('页签与导航共用固定头，普通标题不渲染禁用按钮', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/h5/3/fixture-head']}>
        <Page
          title="设备 A"
          tabs={[
            { key: 'live', title: '实时' },
            { key: 'history', title: '历史' },
          ]}
          tab="live"
        >
          <p>读数</p>
        </Page>
      </MemoryRouter>,
    )
    const chrome = container.querySelector('.h5-chrome')
    expect(chrome?.querySelector('.adm-tabs')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '设备 A' })).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('读数')
  })
  it('等待异步内容增高后恢复列表位置', () => {
    let resize: (() => void) | undefined
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resize = cb
        }
        observe() {}
        disconnect() {}
      },
    )
    const fixture = () =>
      render(
        <MemoryRouter initialEntries={['/h5/3/fixture-scroll']}>
          <Page title="列表">
            <p>异步内容</p>
          </Page>
        </MemoryRouter>,
      )
    const first = fixture()
    const old = screen.getByRole('main')
    old.scrollTop = 320
    fireEvent.scroll(old)
    first.unmount()
    fixture()
    const current = screen.getByRole('main')
    Object.defineProperties(current, { scrollHeight: { value: 1000 }, clientHeight: { value: 400 } })
    resize?.()
    expect(current.scrollTop).toBe(320)
    expect(current.style.getPropertyValue('--collapse')).toBe('1')
  })

  it('scrollResetToken 递增时清除当前路由滚动记忆并回到顶部', () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    const { rerender } = render(
      <MemoryRouter initialEntries={['/h5/3/fixture-reset?siteId=10']}>
        <Page title="列表" scrollResetToken={0}>
          <p>内容</p>
        </Page>
      </MemoryRouter>,
    )
    const main = screen.getByRole('main')
    main.scrollTop = 260
    fireEvent.scroll(main)
    scrollTo.mockClear()

    rerender(
      <MemoryRouter initialEntries={['/h5/3/fixture-reset?siteId=10']}>
        <Page title="列表" scrollResetToken={1}>
          <p>内容</p>
        </Page>
      </MemoryRouter>,
    )
    expect(screen.getByRole('main').scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('小程序内嵌模式下隐藏普通二级页顶栏并同步页面标题', () => {
    markMiniProgramEmbed()
    window.history.replaceState({ idx: 0 }, '', '/h5/3/operations')
    const { container } = render(
      <MemoryRouter initialEntries={['/h5/3/operations']}>
        <Page title="操作记录">
          <p>记录内容</p>
        </Page>
      </MemoryRouter>,
    )
    expect(container.querySelector('.adm-nav-bar')).not.toBeInTheDocument()
    expect(document.title).toBe('操作记录')
    expect(screen.getByRole('main')).toHaveTextContent('记录内容')
  })

  it('小程序内嵌模式下存在站内历史、右侧按钮或可点击标题时也统一隐藏顶栏', () => {
    markMiniProgramEmbed()
    window.history.replaceState({ idx: 1 }, '', '/h5/3/profile')
    const { container } = render(
      <MemoryRouter initialEntries={['/h5/3/me', '/h5/3/profile']} initialIndex={1}>
        <Page
          title={<span>自定义标题</span>}
          pageTitle="设备详情"
          titleClick={() => {}}
          right={<button type="button">操作</button>}
          tools={<div className="h5-chrome-tools">搜索栏</div>}
        >
          <p>资料表单</p>
        </Page>
      </MemoryRouter>,
    )
    expect(container.querySelector('.adm-nav-bar')).not.toBeInTheDocument()
    expect(container.querySelector('.h5-chrome-tools')).toHaveTextContent('搜索栏')
    expect(document.title).toBe('设备详情')
    window.history.replaceState(null, '', '/')
  })
})

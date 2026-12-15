import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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

function rect(top: number, height: number): DOMRect {
  return {
    top,
    bottom: top + height,
    left: 0,
    right: 360,
    width: 360,
    height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }
}

describe('页面外壳', () => {
  it('渲染液态玻璃顶栏、页签与主内容区，普通标题不渲染按钮', () => {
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
    expect(container.querySelector('.lg-topbar')).toBeInTheDocument()
    expect(container.querySelector('.lg-segmented')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '设备 A' })).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('读数')
  })

  it('顶部栏下方搜索向上滚动消失后单行融入顶部栏，滚回顶部还原标题', () => {
    const onChange = vi.fn()
    const onFilter = vi.fn()
    const { container } = render(
      <MemoryRouter initialEntries={['/h5/3/operations']}>
        <Page
          title="操作记录"
          search={{
            value: '',
            onChange,
            placeholder: '搜索操作记录',
            onFilter,
            filterLabel: '筛选记录',
            filterActive: true,
          }}
        >
          <p>记录列表</p>
        </Page>
      </MemoryRouter>,
    )

    const topbar = container.querySelector('.lg-topbar') as HTMLElement
    const slot = container.querySelector('.lg-page-search-slot') as HTMLElement
    expect(topbar).toBeInTheDocument()
    expect(topbar).not.toHaveClass('is-merged')
    expect(screen.getByText('操作记录')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '筛选记录' }).closest('.lg-searchbar')).toBeInTheDocument()

    // 模拟向上滚动：流式搜索栏滑过顶栏底边
    vi.spyOn(topbar, 'getBoundingClientRect').mockReturnValue(rect(10, 52))
    const slotRectSpy = vi.spyOn(slot, 'getBoundingClientRect').mockReturnValue(rect(10, 46))
    fireEvent.scroll(window)

    expect(topbar).toHaveClass('is-merged')
    expect(slot).toHaveClass('is-merged')
    expect(slot).toHaveAttribute('aria-hidden', 'true')
    expect(slot).toHaveAttribute('inert')
    expect(screen.queryByText('操作记录')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '返回' })).toBeInTheDocument()
    const mergedFilter = screen.getByRole('button', { name: '筛选记录' })
    expect(mergedFilter.closest('.lg-topbar')).toBe(topbar)
    expect(mergedFilter.querySelector('.lg-filter-dot')).toBeInTheDocument()

    // 模拟滚回顶部：流式搜索栏回到顶栏下方
    slotRectSpy.mockReturnValue(rect(76, 46))
    fireEvent.scroll(window)

    expect(topbar).not.toHaveClass('is-merged')
    expect(slot).not.toHaveClass('is-merged')
    expect(slot).not.toHaveAttribute('inert')
    expect(screen.getByText('操作记录')).toBeInTheDocument()
  })

  it('融合搜索框失焦时延迟退出融合态，不吞掉相邻筛选按钮点击', () => {
    vi.useFakeTimers()
    const onFilter = vi.fn()
    try {
      const { container } = render(
        <MemoryRouter initialEntries={['/h5/3/operations']}>
          <Page
            title="操作记录"
            search={{
              value: 'A',
              onChange: () => {},
              placeholder: '搜索操作记录',
              onFilter,
              filterLabel: '筛选记录',
            }}
          >
            <p>记录列表</p>
          </Page>
        </MemoryRouter>,
      )

      const topbar = container.querySelector('.lg-topbar') as HTMLElement
      const slot = container.querySelector('.lg-page-search-slot') as HTMLElement
      vi.spyOn(topbar, 'getBoundingClientRect').mockReturnValue(rect(10, 52))
      const slotRectSpy = vi.spyOn(slot, 'getBoundingClientRect').mockReturnValue(rect(10, 46))
      fireEvent.scroll(window)
      expect(topbar).toHaveClass('is-merged')

      const mergedInput = topbar.querySelector('input') as HTMLInputElement
      fireEvent.focus(mergedInput)
      slotRectSpy.mockReturnValue(rect(76, 46))
      fireEvent.scroll(window)
      expect(topbar).toHaveClass('is-merged')

      // 先触发 blur 再点击相邻按钮：按钮仍在 DOM 中，点击正常触发
      fireEvent.blur(mergedInput)
      fireEvent.click(screen.getByRole('button', { name: '筛选记录' }))
      expect(onFilter).toHaveBeenCalledTimes(1)

      act(() => {
        vi.advanceTimersByTime(150)
      })
      expect(topbar).not.toHaveClass('is-merged')
    } finally {
      vi.useRealTimers()
    }
  })

  it('向上滚动后在顶部栏右侧展示 scrolledAction 图标按钮', () => {
    const onSwitch = vi.fn()
    render(
      <MemoryRouter initialEntries={['/h5/3/devices?deviceSn=SN1']}>
        <Page
          title="温室 A(SN1)"
          scrolledAction={
            <button type="button" aria-label="切换设备" onClick={onSwitch}>
              切换
            </button>
          }
        >
          <p>设备详情</p>
        </Page>
      </MemoryRouter>,
    )

    expect(screen.getByText('温室 A(SN1)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '切换设备' })).not.toBeInTheDocument()

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 40 })
    fireEvent.scroll(window)

    const btn = screen.getByRole('button', { name: '切换设备' })
    expect(btn).toBeInTheDocument()
    fireEvent.click(btn)
    expect(onSwitch).toHaveBeenCalledTimes(1)

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    fireEvent.scroll(window)
    expect(screen.queryByRole('button', { name: '切换设备' })).not.toBeInTheDocument()
  })

  it('scrollResetToken 递增时通过文档滚动回到顶部', () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    const { rerender } = render(
      <MemoryRouter initialEntries={['/h5/3/fixture-reset?siteId=10']}>
        <Page title="列表" scrollResetToken={0}>
          <p>内容</p>
        </Page>
      </MemoryRouter>,
    )
    scrollTo.mockClear()

    rerender(
      <MemoryRouter initialEntries={['/h5/3/fixture-reset?siteId=10']}>
        <Page title="列表" scrollResetToken={1}>
          <p>内容</p>
        </Page>
      </MemoryRouter>,
    )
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
    expect(container.querySelector('.lg-topbar')).not.toBeInTheDocument()
    expect(document.title).toBe('操作记录')
    expect(screen.getByRole('main')).toHaveTextContent('记录内容')
  })

  it('小程序内嵌模式下隐藏顶栏，搜索栏降级为独立吸顶展示', () => {
    markMiniProgramEmbed()
    window.history.replaceState({ idx: 1 }, '', '/h5/3/profile')
    const { container } = render(
      <MemoryRouter initialEntries={['/h5/3/me', '/h5/3/profile']} initialIndex={1}>
        <Page
          title={<span>自定义标题</span>}
          pageTitle="操作记录"
          search={{ value: '', onChange: () => {}, placeholder: '搜索记录' }}
          tools={<div className="h5-chrome-tools">扩展栏</div>}
        >
          <p>资料表单</p>
        </Page>
      </MemoryRouter>,
    )
    expect(container.querySelector('.lg-topbar')).not.toBeInTheDocument()
    expect(container.querySelector('.lg-searchbar')).toBeInTheDocument()
    expect(container.querySelector('.h5-chrome-tools')).toHaveTextContent('扩展栏')
    expect(document.title).toBe('操作记录')
    window.history.replaceState(null, '', '/')
  })
})

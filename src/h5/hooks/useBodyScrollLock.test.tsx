import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBodyScrollLock } from './useBodyScrollLock'

function Host({ open }: { open: boolean }) {
  useBodyScrollLock(open)
  return null
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('弹窗底层滚动锁定', () => {
  it('同页开关弹窗只锁根元素，不固定页面或主动滚动', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 320 })

    const { rerender } = render(<Host open />)
    expect(document.documentElement).toHaveClass('h5-scroll-locked')
    expect(document.body).not.toHaveClass('h5-scroll-locked')
    expect(document.body.style.position).toBe('')
    expect(document.body.style.top).toBe('')

    rerender(<Host open={false} />)
    expect(document.documentElement).not.toHaveClass('h5-scroll-locked')
    expect(document.body.style.position).toBe('')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('最后一层弹窗关闭后才解除滚动锁', () => {
    const outer = render(<Host open />)
    const inner = render(<Host open />)
    inner.unmount()
    expect(document.documentElement).toHaveClass('h5-scroll-locked')
    outer.unmount()
    expect(document.documentElement).not.toHaveClass('h5-scroll-locked')
  })

  it('弹窗打开期间发生路由变化时，关闭后回到顶部而不恢复旧滚动位置', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 400 })
    window.history.replaceState(null, '', '/h5/1/devices?deviceSn=A')

    const { rerender } = render(<Host open />)
    window.history.replaceState(null, '', '/h5/1/devices?deviceSn=B')
    rerender(<Host open={false} />)

    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    window.history.replaceState(null, '', '/')
  })
})

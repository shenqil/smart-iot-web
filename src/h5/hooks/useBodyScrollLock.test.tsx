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
  it('打开弹窗时锁定文档滚动，关闭时恢复原滚动位置', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 320 })

    const { rerender } = render(<Host open />)
    expect(document.documentElement).toHaveClass('h5-scroll-locked')
    expect(document.body).toHaveClass('h5-scroll-locked')
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.top).toBe('-320px')

    rerender(<Host open={false} />)
    expect(document.documentElement).not.toHaveClass('h5-scroll-locked')
    expect(document.body.style.position).toBe('')
    expect(scrollTo).toHaveBeenCalledWith(0, 320)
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

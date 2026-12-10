import { describe, expect, it } from 'vitest'
import { focusScrollDelta, visualInsets, visualViewportHeight } from './useVisualViewport'

describe('视觉视口偏差', () => {
  it('工具栏收起、视口与布局等高时不留缝', () => {
    expect(visualInsets({ offsetTop: 0, height: 800, scale: 1 }, 800, false)).toEqual({
      top: 0,
      bottom: 0,
      keyboard: 0,
    })
  })

  it('上滑后浏览器区域变高，底栏跟到视觉底边', () => {
    expect(visualInsets({ offsetTop: 0, height: 740, scale: 1 }, 800, false, 80)).toEqual({
      top: 0,
      bottom: 60,
      keyboard: 0,
    })
  })

  it('视觉视口相对布局视口下移时，吸顶顶边跟着下移', () => {
    expect(visualInsets({ offsetTop: 48.4, height: 700, scale: 1 }, 800, false, 80)).toEqual({
      top: 48,
      bottom: 52,
      keyboard: 0,
    })
  })

  it('停在顶部且工具栏可见时，底栏留出底边', () => {
    expect(visualInsets({ offsetTop: 0, height: 740, scale: 1 }, 800, false, 0)).toEqual({
      top: 0,
      bottom: 60,
      keyboard: 0,
    })
  })

  it('停在顶部下拉时不把回弹当成工具栏', () => {
    expect(visualInsets({ offsetTop: 48.4, height: 700, scale: 1 }, 800, false, 0)).toEqual({
      top: 0,
      bottom: 0,
      keyboard: 0,
    })
  })

  it('软键盘把底边顶高时不把底栏抬到键盘上，页面让出键盘高度', () => {
    expect(visualInsets({ offsetTop: 0, height: 420, scale: 1 }, 800, true)).toEqual({
      top: 0,
      bottom: 0,
      keyboard: 380,
    })
  })

  it('缩放时不改定位', () => {
    expect(visualInsets({ offsetTop: 20, height: 400, scale: 1.5 }, 800, false)).toEqual({
      top: 0,
      bottom: 0,
      keyboard: 0,
    })
  })

  it('输入框底部被挡住时向下滚，已经露出来则不动', () => {
    expect(focusScrollDelta({ top: 500, bottom: 540 }, 0, 420)).toBe(132)
    expect(focusScrollDelta({ top: 40, bottom: 80 }, 0, 420)).toBe(0)
    expect(focusScrollDelta({ top: -20, bottom: 20 }, 0, 420)).toBe(-32)
  })

  it('按视觉视口偏差计算可用高度，避免工具栏或软键盘下越界', () => {
    expect(visualViewportHeight({ top: 0, bottom: 0, keyboard: 0 }, 800)).toBe(800)
    expect(visualViewportHeight({ top: 0, bottom: 60, keyboard: 0 }, 800)).toBe(740)
    expect(visualViewportHeight({ top: 48, bottom: 52, keyboard: 0 }, 800)).toBe(700)
    expect(visualViewportHeight({ top: 0, bottom: 0, keyboard: 380 }, 800)).toBe(420)
  })
})

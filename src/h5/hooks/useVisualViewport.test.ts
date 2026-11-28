import { describe, expect, it } from 'vitest'
import { visualInsets } from './useVisualViewport'

describe('视觉视口偏差', () => {
  it('工具栏收起、视口与布局等高时不留缝', () => {
    expect(visualInsets({ offsetTop: 0, height: 800, scale: 1 }, 800, false)).toEqual({ top: 0, bottom: 0 })
  })

  it('上滑后浏览器区域变高，底栏跟到视觉底边', () => {
    expect(visualInsets({ offsetTop: 0, height: 740, scale: 1 }, 800, false)).toEqual({ top: 0, bottom: 60 })
  })

  it('视觉视口相对布局视口下移时，吸顶顶边跟着下移', () => {
    expect(visualInsets({ offsetTop: 48.4, height: 700, scale: 1 }, 800, false)).toEqual({ top: 48, bottom: 52 })
  })

  it('软键盘把底边顶高时不把底栏抬到键盘上', () => {
    expect(visualInsets({ offsetTop: 0, height: 420, scale: 1 }, 800, true)).toEqual({ top: 0, bottom: 0 })
  })

  it('缩放时不改定位', () => {
    expect(visualInsets({ offsetTop: 20, height: 400, scale: 1.5 }, 800, false)).toEqual({ top: 0, bottom: 0 })
  })
})

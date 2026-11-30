import { describe, expect, it } from 'vitest'
import { rememberTabScroll, tabScrollTarget } from './tabScroll'

describe('文档滚动位置', () => {
  it('离开根 Tab 前记下滚动，隐藏后的 0 不再写入', () => {
    const positions: Record<string, number> = {}
    rememberTabScroll(positions, { page: 'devices', root: true }, { page: 'alarms', root: true }, 480)
    expect(positions.devices).toBe(480)
    rememberTabScroll(positions, { page: 'alarms', root: true }, { page: 'alarms', root: true }, 0)
    expect(positions.alarms).toBeUndefined()
  })

  it('进入子页不覆盖根 Tab 的位置，子页从顶部开始', () => {
    const positions: Record<string, number> = {}
    rememberTabScroll(positions, { page: 'devices', root: true }, { page: 'devices', root: false }, 480)
    rememberTabScroll(positions, { page: 'devices', root: false }, { page: 'devices', root: true }, 200)
    expect(positions.devices).toBe(480)
    expect(tabScrollTarget(false, positions, 'devices')).toBe(0)
    expect(tabScrollTarget(true, positions, 'devices')).toBe(480)
  })
})

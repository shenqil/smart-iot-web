import { describe, expect, it } from 'vitest'
import { deviceWorkspaceTabs, resolveDeviceTab } from './deviceTabs'

const sensors = [{}]
const relays = [{}]

describe('设备工作区页签', () => {
  it('有传感器时是三个页签，有控制时变成四个', () => {
    expect(deviceWorkspaceTabs({ sensors, relays: [] }, false).map((tab) => tab.title)).toEqual([
      '实时',
      '历史',
      '环比',
    ])
    expect(deviceWorkspaceTabs({ sensors, relays }, false).map((tab) => tab.key)).toEqual([
      'realtime',
      'control',
      'history',
      'comparison',
    ])
  })
  it('只有控制时不保留空的实时页，视频设备不显示这些页签', () => {
    expect(deviceWorkspaceTabs({ sensors: [], relays }, false).map((tab) => tab.key)).toEqual(['control'])
    expect(deviceWorkspaceTabs({ sensors, relays }, true)).toEqual([])
  })
  it('无效页签回到当前设备的第一项', () => {
    const tabs = deviceWorkspaceTabs({ sensors: [], relays }, false)
    expect(resolveDeviceTab('history', tabs)).toBe('control')
    expect(resolveDeviceTab('control', tabs)).toBe('control')
  })
})

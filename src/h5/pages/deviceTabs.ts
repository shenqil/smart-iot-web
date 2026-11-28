export interface DeviceTab {
  key: string
  title: string
  icon: string
}

/** 有传感器为实时、历史、环比；有继电器时把控制放在实时后面。 */
export function deviceWorkspaceTabs(
  device: { sensors: readonly unknown[]; relays: readonly unknown[] } | undefined,
  isVideo: boolean,
): DeviceTab[] {
  if (isVideo || !device) return []
  const tabs: DeviceTab[] = []
  if (device.sensors.length) tabs.push({ key: 'realtime', title: '实时', icon: 'sensor' })
  if (device.relays.length) tabs.push({ key: 'control', title: '控制', icon: 'relay' })
  if (device.sensors.length)
    tabs.push({ key: 'history', title: '历史', icon: 'chart' }, { key: 'comparison', title: '环比', icon: 'compare' })
  return tabs
}

export function resolveDeviceTab(requested: string | null, tabs: readonly DeviceTab[]): string {
  if (requested && tabs.some((tab) => tab.key === requested)) return requested
  return tabs[0]?.key ?? 'realtime'
}

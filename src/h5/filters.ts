import type { DeviceFilters } from './api'

const capabilityLabel = { sensor: '采集', relay: '控制', camera: '视频' } as const

export const positiveId = (v: string | null | undefined) => {
  const n = Number(v)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/** 当前生效的筛选，供列表展示和清除。园区单独生效时也要出现，否则无法回到全部设备。 */
export function deviceFilterLabels(filters: DeviceFilters, names: { site?: string; type?: string } = {}): string[] {
  return [
    filters.siteId ? names.site || '当前园区' : '',
    filters.deviceTypeId ? names.type || '类型' : '',
    filters.capability ? capabilityLabel[filters.capability] : '',
    filters.hasAlarm ? '有告警' : '',
  ].filter((label) => label.length > 0)
}
export function readDeviceFilters(p: URLSearchParams): DeviceFilters {
  const cap = p.get('capability')
  return {
    siteId: positiveId(p.get('siteId')),
    deviceTypeId: positiveId(p.get('deviceTypeId')),
    keyword: p.get('keyword')?.trim() || undefined,
    capability: ['sensor', 'relay', 'camera'].includes(cap ?? '') ? (cap as DeviceFilters['capability']) : undefined,
    hasAlarm: p.get('hasAlarm') === 'true' || undefined,
  }
}

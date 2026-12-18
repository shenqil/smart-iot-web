import './markers.css'
import type { LngLat } from './types'

/**
 * 跨端地图标点描述符与工厂 (PC / 大屏 / H5 共用)
 * - 大屏 (影像底图) 用 dark 主题标签，管理端 / 数据端 / H5 用 light 主题标签
 * - 状态同时用颜色、角标、文字区分：在线 青色 / 离线 灰色 + ○ / 告警 红色 + 数量 + 地面光圈 / 选中 放大 + 金环
 */

export type MarkerTheme = 'light' | 'dark'

export type DeviceGlyphKind = 'gateway' | 'soil' | 'weather' | 'lamp' | 'camera' | 'valve' | 'device'

export interface MarkerDescriptor {
  className: string
  html: string
  /** 气泡相对锚点 [x, y] 像素偏移 */
  popupOffset: [number, number]
}

export interface ClusterItem {
  id: number | string
  position: LngLat
  icon: MarkerDescriptor
  /** 悬浮提示 / 读屏文字 */
  title: string
  /** 视觉状态签名 (状态、选中等)；签名不变时不重建标点 */
  sig: string
  /** 有告警：所在聚合外圈变红 */
  alarm?: boolean
  /** 选中、告警的标点放在上层 */
  zIndexOffset?: number
  onClick?: () => void
}

export interface LocatedDevicePoint {
  id: string
  name: string
  online: boolean
  alarms: number
  longitude: number
  latitude: number
  typeName?: string
  iconUrl?: string
}

const GLYPHS: Record<DeviceGlyphKind | 'site' | 'pick', string> = {
  gateway: '<path d="M3 20V10l9-6 9 6v10"/><path d="M3 20h18M9 20v-6h6v6"/>',
  soil: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  weather: '<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.5A3.5 3.5 0 1 1 17 18Z"/>',
  lamp: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z"/>',
  camera: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/>',
  valve: '<path d="M3 12h18M12 12V6M8 6h8"/><circle cx="12" cy="12" r="3.5"/>',
  device:
    '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  site: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  pick: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
}

const svg = (kind: keyof typeof GLYPHS, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[kind]}</svg>`

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c])

/** 按设备类型名称选内置图标 (字典没有配置图标时使用) */
export function deviceGlyphKind(typeName: string | null | undefined): DeviceGlyphKind {
  if (!typeName) return 'device'
  if (/视频|摄像/.test(typeName)) return 'camera'
  if (/墒情|土壤/.test(typeName)) return 'soil'
  if (/气象/.test(typeName)) return 'weather'
  if (/杀虫|虫情|诱捕/.test(typeName)) return 'lamp'
  if (/水肥|阀|灌溉|泵|卷帘|卷膜|控制器/.test(typeName)) return 'valve'
  if (/网关|温室|大棚/.test(typeName)) return 'gateway'
  return 'device'
}

export type DeviceMarkerState = 'online' | 'offline' | 'alarm'

export const deviceMarkerState = (d: { online: boolean; alarms: number; kind?: DeviceGlyphKind }): DeviceMarkerState =>
  d.kind === 'camera' ? 'online' : d.alarms > 0 ? 'alarm' : d.online ? 'online' : 'offline'

const STATE_TEXT: Record<DeviceMarkerState, string> = { online: '在线', offline: '离线', alarm: '告警' }

const alarmBadge = (n: number) => (n > 99 ? '99+' : String(n))

export interface DeviceMarkerOptions {
  name: string
  online: boolean
  alarms: number
  kind: DeviceGlyphKind
  iconUrl?: string
  selected?: boolean
  theme: MarkerTheme
}

/** 标点悬浮提示 / 读屏文字：名称 + 状态 */
export const deviceMarkerTitle = (
  o: Pick<DeviceMarkerOptions, 'name' | 'online' | 'alarms'> & { kind?: DeviceGlyphKind },
) => {
  if (o.kind === 'camera') return `${o.name} · 在线`
  const s = deviceMarkerState(o)
  return `${o.name} · ${s === 'alarm' ? `${alarmBadge(o.alarms)} 条未处理告警` : STATE_TEXT[s]}`
}

/** 设备定位针：锚点在针尖；告警、选中时名称常驻，其余在缩放 ≥ 15 级时显示 */
export function deviceMarkerIcon(o: DeviceMarkerOptions): MarkerDescriptor {
  const isCamera = o.kind === 'camera'
  const state = isCamera ? 'online' : deviceMarkerState(o)
  const cls = ['siot-mk', `siot-mk--${o.theme}`, `is-${state}`, o.selected ? 'is-sel' : ''].filter(Boolean).join(' ')
  const glyph = o.iconUrl ? `<img src="${escapeHtml(o.iconUrl)}" alt="">` : svg(o.kind, o.selected ? 22 : 18)
  const rings = o.selected
    ? '<span class="siot-mk__ring is-gold"></span><span class="siot-mk__ring is-gold is-late"></span>'
    : !isCamera && state === 'alarm'
      ? '<span class="siot-mk__ring"></span><span class="siot-mk__ring is-late"></span>'
      : ''
  const badge =
    !isCamera && state === 'alarm'
      ? `<span class="siot-mk__badge">${alarmBadge(o.alarms)}</span>`
      : !isCamera && state === 'offline'
        ? '<span class="siot-mk__badge is-off">○</span>'
        : ''
  const st = isCamera || state === 'online' ? '' : `<span class="siot-mk__st">${STATE_TEXT[state]}</span>`
  return {
    className: cls,
    html: `${rings}<span class="siot-mk__gnd"></span><span class="siot-mk__pin"><span class="siot-mk__glyph">${glyph}</span></span>${badge}<span class="siot-mk__lbl">${escapeHtml(o.name)}${st}</span>`,
    popupOffset: [0, o.selected ? -60 : -50],
  }
}

/** 设备数据 → 聚合图层项 (PC / 大屏 / H5 共用) */
export function deviceClusterItem(
  d: LocatedDevicePoint,
  opts: { selected?: boolean; theme: MarkerTheme; kind?: DeviceGlyphKind; onClick?: () => void },
): ClusterItem {
  const kind = opts.kind ?? deviceGlyphKind(d.typeName)
  const isCamera = kind === 'camera'
  return {
    id: d.id,
    position: [d.longitude, d.latitude],
    icon: deviceMarkerIcon({
      name: d.name,
      online: d.online,
      alarms: d.alarms,
      kind,
      iconUrl: d.iconUrl,
      selected: opts.selected,
      theme: opts.theme,
    }),
    title: deviceMarkerTitle({ ...d, kind }),
    sig: `${d.name}|${d.online}|${d.alarms}|${kind}|${d.iconUrl ?? ''}|${opts.selected ? 1 : 0}`,
    alarm: !isCamera && d.alarms > 0,
    zIndexOffset: opts.selected ? 2000 : !isCamera && d.alarms > 0 ? 1000 : 0,
    onClick: opts.onClick,
  }
}

export type SiteMarkerStatus = 'active' | 'under_construction' | 'inactive' | string

const SITE_STATUS_TEXT: Record<string, string> = { active: '运营中', under_construction: '建设中', inactive: '已停用' }

export interface SiteMarkerOptions {
  name: string
  status: SiteMarkerStatus
  online?: number
  total?: number
  alarms?: number
  theme: MarkerTheme
}

/** 园区方牌：运营中 青色 / 建设中 橙色斜纹 / 停用 灰色 */
export function siteMarkerIcon(o: SiteMarkerOptions): MarkerDescriptor {
  const status = SITE_STATUS_TEXT[o.status] ? o.status : 'inactive'
  const sub =
    o.total != null && status === 'active'
      ? `<b>${o.online ?? 0}/${o.total}</b> 在线${o.alarms ? ` · <em>告警 ${o.alarms}</em>` : ''}`
      : SITE_STATUS_TEXT[status]
  return {
    className: `siot-site siot-site--${o.theme} is-${status}`,
    html: `<span class="siot-site__card"><span class="siot-site__ico">${svg('site')}</span><span class="siot-site__txt"><span class="siot-site__name">${escapeHtml(o.name)}</span><span class="siot-site__sub">${sub}</span></span></span><span class="siot-site__tip"></span><span class="siot-mk__gnd"></span>`,
    popupOffset: [0, -70],
  }
}

export const siteMarkerTitle = (o: Pick<SiteMarkerOptions, 'name' | 'status'>) =>
  `${o.name} · ${SITE_STATUS_TEXT[o.status] ?? o.status}`

/** 聚合标点：数字为设备数；内含告警设备时外圈变红 */
export function clusterIcon(count: number, hasAlarm: boolean): MarkerDescriptor {
  return {
    className: `siot-clu${hasAlarm ? ' is-al' : ''}`,
    html: `<span>${count > 999 ? '999+' : count}</span>`,
    popupOffset: [0, -24],
  }
}

/** 地图选点定位针 */
export function pickMarkerIcon(): MarkerDescriptor {
  return {
    className: 'siot-mk siot-mk--light is-pick is-sel-lite',
    html: `<span class="siot-mk__gnd"></span><span class="siot-mk__pin"><span class="siot-mk__glyph">${svg('pick')}</span></span>`,
    popupOffset: [0, -48],
  }
}

/** 增量同步 MapLibre DOM Marker 节点 (保留全部 maplibregl-* 状态类如 draggable/covered，避免丢失光标与闪烁) */
export function syncMarkerElement(
  el: HTMLElement,
  desc: MarkerDescriptor,
  opts?: { title?: string; interactive?: boolean },
) {
  const maplibreClasses = Array.from(el.classList).filter((c) => c.startsWith('maplibregl-'))
  const prefix = maplibreClasses.length ? `${maplibreClasses.join(' ')} ` : ''
  el.className = `${prefix}${desc.className}${opts?.interactive ? ' is-interactive' : ''}`
  if (el.innerHTML !== desc.html) {
    el.innerHTML = desc.html
  }
  if (opts?.title != null) {
    el.title = opts.title
    el.setAttribute('aria-label', opts.title)
  } else {
    el.removeAttribute('title')
    el.removeAttribute('aria-label')
  }
  if (opts?.interactive) {
    el.tabIndex = 0
    el.setAttribute('role', 'button')
  } else {
    el.removeAttribute('tabindex')
    el.removeAttribute('role')
  }
}

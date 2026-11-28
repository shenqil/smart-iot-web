import type { AppDevice } from '@shared/api/device'
import type { Realtime } from '@shared/telemetry/lib/realtime'
import { Icon } from './Icon'

export function deviceOnline(
  device: Pick<AppDevice, 'online'> | undefined,
  realtime?: Pick<Realtime, 'online'>,
): boolean | undefined {
  if (!device) return undefined
  return realtime?.online ?? device.online
}

/** 在线、离线、未知各用一个图标，名称留给读屏。 */
export function DeviceStatus({ online }: { online: boolean | undefined }) {
  const known = online !== undefined
  const label = !known ? '状态未知' : online ? '在线' : '离线'
  const icon = !known ? 'unknown' : online ? 'online' : 'offline'
  return (
    <span
      className={`h5-presence${online ? ' is-on' : ''}${known ? '' : ' is-unknown'}`}
      role="img"
      aria-label={label}
      title={label}
    >
      <Icon name={icon} size={16} />
    </span>
  )
}

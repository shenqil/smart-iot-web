import type { AppDevice } from '@shared/api/device'
import type { Realtime } from '@shared/telemetry/lib/realtime'

export function deviceOnline(
  device: Pick<AppDevice, 'online'> | undefined,
  realtime?: Pick<Realtime, 'online'>,
): boolean | undefined {
  if (!device) return undefined
  return realtime?.online ?? device.online
}

/** 液态玻璃在线/离线/故障状态标签 */
export function DeviceStatus({
  online,
  onlineState,
}: {
  online: boolean | undefined
  onlineState?: AppDevice['onlineState']
}) {
  if (onlineState === 'fault') {
    return (
      <span className="lg-tag severe" role="status" aria-label="故障">
        故障
      </span>
    )
  }
  const known = online !== undefined
  const label = !known ? '未知' : online ? '在线' : '离线'
  const cls = !known ? 'offline' : online ? 'online' : 'offline'
  return (
    <span className={`lg-tag ${cls}`} role="status" aria-label={label}>
      {label}
    </span>
  )
}

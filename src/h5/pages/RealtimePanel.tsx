import { type AppSensor, agoText, type Readings, readSensor } from '@shared/telemetry/lib/realtime'
import { SensorTile } from '../components/SensorTile'
import { Notice } from '../ui'

export function RealtimePanel({
  sensors,
  values,
  trail,
  online,
  stale,
  updatedAt,
  now,
  isError,
  hasData,
  outOfRange,
}: {
  sensors: AppSensor[]
  values?: Readings
  trail: Record<number, number[]>
  online: boolean | undefined
  stale: boolean
  updatedAt?: string
  now: number
  isError: boolean
  hasData: boolean
  outOfRange: number
}) {
  const ordered = [...sensors].sort((a, b) => {
    const alert = (sensor: AppSensor) => {
      const state = readSensor(sensor, values).state
      return state === 'over' || state === 'under' ? 0 : 1
    }
    return alert(a) - alert(b) || a.channel - b.channel
  })

  return (
    <>
      {online === false && <Notice>设备离线，显示最后一次上报数据。</Notice>}
      {stale && <Notice tone="warning">设备在线，但传感器数据已超过三个采集周期未更新。</Notice>}
      {isError && <Notice tone="warning">刷新失败{hasData ? '，保留上次读数' : '，下拉重试'}</Notice>}
      {outOfRange > 0 && <Notice tone="warning">{outOfRange} 路传感器超出量程</Notice>}

      <div className="lg-metric-grid">
        {ordered.map((sensor) => (
          <SensorTile
            key={sensor.channel}
            sensor={sensor}
            values={values}
            trail={trail[sensor.channel] ?? []}
            online={online}
          />
        ))}
      </div>

      <p className="lg-hint lg-hint-light" style={{ textAlign: 'center' }}>
        共 {sensors.length} 路传感器 · 数据更新于 {agoText(updatedAt, now)}
      </p>
    </>
  )
}

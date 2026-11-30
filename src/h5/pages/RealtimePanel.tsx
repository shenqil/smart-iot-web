import { type AppSensor, agoText, type Readings, readSensor } from '@shared/telemetry/lib/realtime'
import { SensorTile } from '../components/SensorTile'
import { Card, Notice } from '../ui'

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
      {online === false && <Notice>设备离线，显示最后一次数据。</Notice>}
      {stale && <Notice tone="warning">设备仍在线，但传感器数据已超过三个采集周期未更新。</Notice>}
      <Card
        title={
          <>
            实时数据<small>{sensors.length} 路</small>
          </>
        }
      >
        {isError && <p className="h5-reading-note">刷新失败{hasData ? '，保留上次读数' : '，下拉重试'}</p>}
        {outOfRange > 0 && <p className="h5-reading-note">{outOfRange} 路超出量程</p>}
        <p className="h5-muted">更新于 {agoText(updatedAt, now)}</p>
        <div className="h5-reading-grid">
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
      </Card>
    </>
  )
}

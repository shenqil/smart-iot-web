import { decimalsOf, formatValue } from '@shared/lib/resolution'
import { SENSOR_TONE, sensorKind } from '@shared/telemetry/lib/channelKind'
import type { AppSensor, Readings } from '@shared/telemetry/lib/realtime'
import { readSensor } from '@shared/telemetry/lib/realtime'
import { SensorGlyph } from '@shared/telemetry/realtime/ChannelGlyph'
import { Sparkline } from '@shared/telemetry/realtime/Sparkline'

/** 液态玻璃传感器实时指标卡 */
export function SensorTile({
  sensor,
  values,
  trail = [],
  online,
}: {
  sensor: AppSensor
  values?: Readings
  trail?: number[]
  online?: boolean
}) {
  const reading = readSensor(sensor, values)
  const { config, name, text, state, position } = reading
  const alert = state === 'over' || state === 'under'
  const noValue = state === 'invalid' || state === 'empty'
  const offline = online === false
  const unit = config.unit?.trim()
  const kind = sensorKind(config)
  const tone = offline || noValue ? '#7c8b86' : alert ? '#d97706' : SENSOR_TONE[kind]
  const decimals = decimalsOf(config.resolution)
  const delta = !noValue && trail.length >= 2 ? trail[trail.length - 1] - trail[trail.length - 2] : 0
  const deltaText = Math.abs(delta).toFixed(decimals)
  const showDelta = !offline && Number(deltaText) !== 0
  const mark = alert ? (state === 'over' ? '超上限' : '超下限') : ''
  const percent = position == null ? 0 : Math.min(Math.max(position * 100, 0), 100)

  return (
    <article
      className="lg-metric lg-glass"
      style={{
        opacity: offline ? 0.72 : 1,
        borderColor: alert ? 'rgba(245,158,11,0.65)' : undefined,
      }}
      aria-label={`${name} 通道 ${config.channel} ${text}${unit ? ` ${unit}` : ''}${mark ? ` ${mark}` : ''}`}
    >
      <div className="lg-row" style={{ gap: 8 }}>
        <span
          className="lg-tile"
          style={{
            width: 30,
            height: 30,
            borderRadius: 10,
            background: tone,
            fontSize: 15,
          }}
        >
          {config.iconUrl ? (
            <img src={config.iconUrl} alt="" style={{ width: 17, height: 17, objectFit: 'contain' }} />
          ) : (
            <SensorGlyph kind={kind} />
          )}
        </span>
        <div className="lg-grow">
          <div className="lg-ellipsis" style={{ fontSize: 13, fontWeight: 700, color: 'var(--lg-ink2)' }}>
            {name}
          </div>
          <div style={{ fontSize: 11, color: 'var(--lg-muted)' }}>通道 {config.channel}</div>
        </div>
      </div>

      <div className="lg-metric-val" style={{ color: alert ? 'var(--lg-amber)' : 'var(--lg-ink)' }}>
        {text}
        {!noValue && unit ? <small>{unit}</small> : null}
      </div>

      {(alert || showDelta) && (
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 650,
            marginTop: 4,
            color: alert ? 'var(--lg-amber)' : 'var(--lg-green)',
          }}
        >
          {alert ? mark : `${delta > 0 ? '↑' : '↓'} ${deltaText}`}
        </div>
      )}

      {trail.length >= 2 && (
        <div style={{ marginTop: 6, height: 22 }}>
          <Sparkline values={trail} color={tone} />
        </div>
      )}

      {position != null ? (
        <>
          <div className="lg-bar">
            <i style={{ width: `${percent}%`, background: tone }} />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--lg-muted)',
              marginTop: 5,
            }}
          >
            <span>{formatValue(config.rangeMin, config.resolution)}</span>
            <span>
              {formatValue(config.rangeMax, config.resolution)}
              {unit ? ` ${unit}` : ''}
            </span>
          </div>
        </>
      ) : (
        <div style={{ fontSize: 11.5, color: 'var(--lg-muted)', marginTop: 8 }}>
          {state === 'invalid' ? '该通道未接传感器' : state === 'empty' ? '暂无数据' : '未配置量程'}
        </div>
      )}
    </article>
  )
}

import { decimalsOf, formatValue } from '@shared/lib/resolution'
import { SENSOR_TONE, sensorKind } from '@shared/telemetry/lib/channelKind'
import type { AppSensor, Readings } from '@shared/telemetry/lib/realtime'
import { readSensor } from '@shared/telemetry/lib/realtime'
import { SensorGlyph } from '@shared/telemetry/realtime/ChannelGlyph'
import { Sparkline } from '@shared/telemetry/realtime/Sparkline'
import type { CSSProperties } from 'react'

/** 移动端实时卡片：结构和电脑端一致，读数、趋势、量程放在两列里。 */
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
  const tone = offline || noValue ? 'var(--h5-muted)' : alert ? 'var(--h5-warning)' : SENSOR_TONE[kind]
  const standard = config.standardName?.trim()
  const subtitle = standard && standard !== name ? standard : ''
  const decimals = decimalsOf(config.resolution)
  const delta = !noValue && trail.length >= 2 ? trail[trail.length - 1] - trail[trail.length - 2] : 0
  const deltaText = Math.abs(delta).toFixed(decimals)
  const showDelta = !offline && Number(deltaText) !== 0
  const mark = alert ? (state === 'over' ? '超上限' : '超下限') : ''
  const percent = position == null ? 0 : Math.min(Math.max(position * 100, 0), 100)
  return (
    <article
      style={{ '--tone': tone } as CSSProperties}
      className={`h5-reading-tile${alert ? ' is-alert' : ''}${offline ? ' is-offline' : ''}`}
      aria-label={`${name} 通道 ${config.channel} ${text}${unit ? ` ${unit}` : ''}${mark ? ` ${mark}` : ''}`}
    >
      <header>
        <span className="h5-reading-glyph">
          {config.iconUrl ? <img src={config.iconUrl} alt="" /> : <SensorGlyph kind={kind} />}
        </span>
        <span>
          <strong>
            <span>{name}</span>
            <span className="h5-reading-channel">{config.channel}</span>
          </strong>
          {subtitle ? <small>{subtitle}</small> : null}
        </span>
      </header>
      <p>
        <b>
          {text}
          {!noValue && unit ? <small>{unit}</small> : null}
        </b>
        {alert ? (
          <em>{mark}</em>
        ) : showDelta ? (
          <em>
            {delta > 0 ? '↑' : '↓'} {deltaText}
          </em>
        ) : null}
      </p>
      <div className="h5-spark">
        <Sparkline values={trail} color={tone} />
      </div>
      {position != null ? (
        <div
          className="h5-reading-range"
          title={`量程 ${formatValue(config.rangeMin, config.resolution)} ~ ${formatValue(config.rangeMax, config.resolution)}${unit ? ` ${unit}` : ''}`}
        >
          <span className="h5-reading-track">
            <i style={{ width: `${percent}%` }} />
            <i className="h5-reading-dot" style={{ left: `${percent}%` }} />
          </span>
          <small>
            <span>{formatValue(config.rangeMin, config.resolution)}</span>
            <span>
              {formatValue(config.rangeMax, config.resolution)}
              {unit ? ` ${unit}` : ''}
            </span>
          </small>
        </div>
      ) : (
        <small className="h5-reading-empty">
          {state === 'invalid' ? '该通道未接传感器' : state === 'empty' ? '暂无数据' : '未配置量程'}
        </small>
      )}
    </article>
  )
}

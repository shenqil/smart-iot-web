import type { AppDevice } from '@shared/api/device'
import { SENSOR_TONE, sensorKind } from '@shared/telemetry/lib/channelKind'
import { agoText, byChannel, readSensor } from '@shared/telemetry/lib/realtime'
import { realtimeQuery } from '@shared/telemetry/realtime/api'
import { SensorGlyph } from '@shared/telemetry/realtime/ChannelGlyph'
import { type QueryKey, useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useRef, useState } from 'react'
import { useCompanyId } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { fmtDateTime } from '@/lib/time'
import { DeviceStatus, deviceOnline } from '../components/DeviceStatus'
import { deviceTileStyle } from '../deviceCards'
import { Card, Icon, Loading, LocalErrorBoundary, useVisible } from '../ui'
import RelayPanel from './RelayPanel'

const Video = lazy(() => import('./VideoPanel'))

export function MapDeviceDrawer({
  device,
  deviceQueryKey,
  camera,
  typeName,
  close,
}: {
  device: AppDevice
  deviceQueryKey: QueryKey
  camera: boolean
  typeName: string
  close: () => void
}) {
  const tile = deviceTileStyle(typeName)
  const cid = useCompanyId()
  const visible = useVisible()
  const [expanded, setExpanded] = useState(false)
  const start = useRef<{ id: number; y: number } | null>(null)
  const dragged = useRef(false)
  const hasChannels = !!(device.sensors.length || device.relays.length)
  const rt = useQuery({ ...realtimeQuery(cid, device.deviceSn), enabled: visible && !camera && hasChannels })
  const now = useNow(10000)
  const sensorsAt = rt.data?.sensorsAt
  const online = deviceOnline(device, camera ? undefined : rt.data)
  return (
    <aside className="gis-drawer lg-glass-strong" data-expanded={expanded} aria-label={device.name}>
      <button
        type="button"
        className="gis-grip"
        aria-label={expanded ? '收起面板' : '展开面板'}
        aria-expanded={expanded}
        onClick={(e) => {
          if (!dragged.current || e.detail === 0) setExpanded(!expanded)
        }}
        onPointerDown={(e) => {
          if (e.isPrimary === false) return
          dragged.current = false
          start.current = { id: e.pointerId, y: e.clientY }
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId)
          } catch {
            // 部分 WebView 在指针失效后会抛错，仍可处理手柄内的抬起事件。
          }
        }}
        onPointerCancel={(e) => {
          if (start.current?.id === e.pointerId) start.current = null
        }}
        onPointerUp={(e) => {
          if (!start.current || start.current.id !== e.pointerId) return
          const delta = e.clientY - start.current.y
          start.current = null
          dragged.current = Math.abs(delta) > 30
          if (delta < -30) setExpanded(true)
          if (delta > 30) {
            if (expanded) setExpanded(false)
            else close()
          }
        }}
      />
      <div className="lg-row">
        <span className="lg-tile lg-tile-sm" style={{ background: tile.bg }}>
          <Icon name={tile.icon} size={18} />
        </span>
        <div className="lg-grow">
          <strong className="lg-ellipsis" style={{ display: 'block' }}>
            {device.name}
          </strong>
          <div className="lg-list-sub lg-ellipsis">{device.deviceSn}</div>
        </div>
        <DeviceStatus online={online} onlineState={device.onlineState} />
        <button type="button" className="lg-icon-btn" aria-label="关闭卡片" onClick={close}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="gis-scroll">
        {camera ? (
          <LocalErrorBoundary>
            <Suspense fallback={<Loading />}>
              <Video device={device} preview />
            </Suspense>
          </LocalErrorBoundary>
        ) : (
          <>
            {!hasChannels && <p className="lg-muted">暂未配置数据或控制通道</p>}
            {hasChannels && (
              <Card className="gis-channels">
                {rt.isPending && <Loading />}
                {rt.isError && (
                  <button className="lg-sec-link" type="button" onClick={() => void rt.refetch()}>
                    数据刷新失败，点击重试
                  </button>
                )}
                {device.sensors.length > 0 && !rt.isPending && (
                  <section className="gis-sensors">
                    <div className="lg-sec-head">
                      <h3>实时数据</h3>
                      {sensorsAt ? (
                        <time className="lg-muted" dateTime={sensorsAt} title={fmtDateTime(sensorsAt)}>
                          {online ? '更新于' : '离线 · 最后上报'} {agoText(sensorsAt, now)}
                        </time>
                      ) : (
                        !online && <span className="lg-muted">离线</span>
                      )}
                    </div>
                    {byChannel(device.sensors).map((sensor) => {
                      const { name, state, text, value } = readSensor(sensor, rt.data?.sensors)
                      const kind = sensorKind(sensor)
                      const alert = state === 'over' ? '超上限' : state === 'under' ? '低于下限' : null
                      return (
                        <div key={sensor.channel} className="gis-reading" data-alert={!!alert}>
                          <span
                            className="gis-sensor-icon"
                            style={{ color: kind === 'generic' ? 'var(--lg-green)' : SENSOR_TONE[kind] }}
                          >
                            {sensor.iconUrl ? <img alt="" src={sensor.iconUrl} /> : <SensorGlyph kind={kind} />}
                          </span>
                          <span className="lg-grow gis-sensor-name">{name}</span>
                          <span className="gis-value" data-missing={value == null}>
                            {alert && <small>{alert}</small>}
                            <b>{text}</b>
                            {value != null && sensor.unit && <span>{sensor.unit}</span>}
                          </span>
                        </div>
                      )
                    })}
                  </section>
                )}
                {device.relays.length > 0 && !rt.isPending && (
                  <section className="gis-relays">
                    <RelayPanel
                      compact
                      deviceQueryKey={deviceQueryKey}
                      device={device}
                      realtime={rt.data}
                      realtimeError={rt.isError || !visible}
                    />
                  </section>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </aside>
  )
}

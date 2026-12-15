import type { AppDevice } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { byChannel, isVideoDeviceType, readSensor } from '@shared/telemetry/lib/realtime'
import { realtimeQuery } from '@shared/telemetry/realtime/api'
import { useQuery } from '@tanstack/react-query'
import { memo } from 'react'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { useInView } from '@/hooks/useInView'
import { mobileDeviceQuery } from './api'
import { DeviceStatus, deviceOnline } from './components/DeviceStatus'
import type { DeviceBookmark } from './preferences'
import { Icon, StatusTag, useVisible } from './ui'

export function deviceTileStyle(typeName: string): { icon: string; bg: string } {
  if (/视频|摄像/.test(typeName)) return { icon: 'camera', bg: 'linear-gradient(150deg,#60a5fa,#2563eb)' }
  if (/气象/.test(typeName)) return { icon: 'sun', bg: 'linear-gradient(150deg,#38bdf8,#0284c7)' }
  if (/温室/.test(typeName)) return { icon: 'thermo', bg: 'linear-gradient(150deg,#fbbf24,#f97316)' }
  if (/灌溉|水肥/.test(typeName)) return { icon: 'drop', bg: 'linear-gradient(150deg,#2dd4bf,#0d9488)' }
  if (/控制|阀/.test(typeName)) return { icon: 'relay', bg: 'linear-gradient(150deg,#a78bfa,#7c3aed)' }
  if (/墒情|土壤/.test(typeName)) return { icon: 'sprout', bg: 'linear-gradient(150deg,#34d399,#059669)' }
  return { icon: 'devices', bg: 'linear-gradient(150deg,#34d399,#0b7a58)' }
}

export function DeviceBookmarkCard({ bookmark }: { bookmark: DeviceBookmark }) {
  const cid = useCompanyId()
  const visible = useVisible()
  const types = useDeviceTypes()
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '120px', triggerOnce: true })
  const device = useQuery({
    ...mobileDeviceQuery(cid, bookmark.deviceSn, bookmark.siteId),
    enabled: inView && visible,
    refetchInterval: false,
  })
  const d = device.isError ? undefined : device.data
  const typeName = types.nameOf(d?.deviceTypeId)
  const isVideo = isVideoDeviceType(typeName)
  const rt = useQuery({
    ...realtimeQuery(cid, d?.deviceSn ?? bookmark.deviceSn),
    enabled: inView && visible && !isVideo && !!d?.sensors.length,
    refetchInterval: false,
  })
  const sensor = d ? byChannel(d.sensors)[0] : undefined
  const reading = !isVideo && sensor ? readSensor(sensor, rt.data?.sensors) : null
  const online = deviceOnline(d, rt.data)
  const tile = deviceTileStyle(typeName)

  return (
    <div ref={ref}>
      <Link
        className="lg-glass lg-press"
        style={{ display: 'block', padding: 14, borderRadius: 20 }}
        to={`/h5/${cid}/devices?deviceSn=${encodeURIComponent(bookmark.deviceSn)}${bookmark.siteId ? `&siteId=${bookmark.siteId}` : ''}`}
      >
        <div className="lg-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <span className="lg-tile lg-tile-sm" style={{ background: tile.bg }}>
            <Icon name={tile.icon} size={18} />
          </span>
          {device.isError ? (
            <StatusTag tone="warning">暂不可用</StatusTag>
          ) : device.isPending ? (
            <StatusTag tone="neutral">加载中</StatusTag>
          ) : (
            <DeviceStatus online={online} onlineState={d?.onlineState} />
          )}
        </div>

        <div className="lg-list-name lg-ellipsis">{d?.name ?? bookmark.name}</div>

        {reading ? (
          <>
            <div style={{ fontSize: 22, fontWeight: 850, color: 'var(--lg-green)', marginTop: 6 }}>
              {reading.text}
              <small style={{ fontSize: 12, fontWeight: 600, color: 'var(--lg-muted)', marginLeft: 3 }}>
                {sensor?.unit}
              </small>
            </div>
            <div className="lg-list-sub lg-ellipsis">
              {reading.name}
              {online !== true ? ' · 上次上报' : ''}
              {rt.isError ? ' · 刷新失败' : ''}
            </div>
          </>
        ) : (
          <div className="lg-list-sub lg-ellipsis" style={{ marginTop: 6 }}>
            {device.isError
              ? '失效设备可移除'
              : isVideo
                ? '视频监控'
                : d?.relays.length
                  ? `${d.relays.length} 路继电器`
                  : '查看设备详情'}
          </div>
        )}
      </Link>
    </div>
  )
}

export const DeviceListItem = memo(function DeviceListItem({
  device,
  typeName,
  to,
  favorite,
  onFavorite,
}: {
  device: AppDevice
  typeName: string
  to: string
  favorite: boolean
  onFavorite: () => void
}) {
  const cid = useCompanyId()
  const visible = useVisible()
  const { ref, inView } = useInView<HTMLElement>({ rootMargin: '120px' })
  const sensor = byChannel(device.sensors)[0]
  const isVideo = isVideoDeviceType(typeName)
  const track = !isVideo && !!sensor
  const q = useQuery({
    ...realtimeQuery(cid, device.deviceSn),
    enabled: visible && inView && track,
  })
  const reading = track && sensor ? readSensor(sensor, q.data?.sensors) : null
  const shown = reading && reading.state !== 'empty' && reading.state !== 'invalid' ? reading : null
  const note = !track
    ? null
    : q.isError
      ? '刷新失败'
      : !q.isFetched
        ? null
        : !reading || reading.state === 'empty'
          ? '等待上报'
          : reading.state === 'invalid'
            ? '无读数'
            : null
  const tile = deviceTileStyle(typeName)

  return (
    <article ref={ref} className="lg-list-row" style={{ gap: 10 }}>
      <Link to={to} className="lg-row lg-grow" style={{ gap: 10 }}>
        <span className="lg-tile lg-tile-sm" style={{ background: tile.bg }}>
          <Icon name={tile.icon} size={18} />
        </span>
        <span className="lg-grow">
          <span className="lg-list-name lg-ellipsis">{device.name}</span>
          <span className="lg-list-sub lg-ellipsis">
            {typeName} · {device.deviceSn}
            {shown ? (
              <>
                {' · '}
                {shown.name}{' '}
                <b style={{ color: 'var(--lg-green)' }}>
                  {shown.text}
                  {sensor?.unit}
                </b>
              </>
            ) : null}
            {note ? ` · ${note}` : null}
          </span>
        </span>
      </Link>
      <div className="lg-row" style={{ gap: 6, flex: 'none' }}>
        <DeviceStatus online={deviceOnline(device, q.data)} onlineState={device.onlineState} />
        {device.status !== 'active' && <StatusTag tone="warning">停用</StatusTag>}
        <button
          type="button"
          aria-pressed={favorite}
          aria-label={`${favorite ? '取消关注' : '关注'}${device.name}`}
          onClick={onFavorite}
          style={{
            width: 32,
            height: 32,
            display: 'grid',
            placeItems: 'center',
            color: favorite ? '#e2483a' : 'var(--lg-muted)',
          }}
        >
          <Icon name={favorite ? 'heartFill' : 'heart'} size={18} />
        </button>
      </div>
    </article>
  )
})

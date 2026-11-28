import type { AppDevice } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { byChannel, isVideoDeviceType, readSensor } from '@shared/telemetry/lib/realtime'
import { realtimeQuery } from '@shared/telemetry/realtime/api'
import { useQuery } from '@tanstack/react-query'
import { Button } from 'antd-mobile'
import { memo } from 'react'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { useInView } from '@/hooks/useInView'
import { mobileDeviceQuery } from './api'
import { DeviceStatus, deviceOnline } from './components/DeviceStatus'
import type { DeviceBookmark } from './preferences'
import { Icon, StatusTag, useVisible } from './ui'

export function DeviceBookmarkCard({ bookmark }: { bookmark: DeviceBookmark }) {
  const cid = useCompanyId(),
    visible = useVisible(),
    types = useDeviceTypes(),
    { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '120px', triggerOnce: true })
  const device = useQuery({
    ...mobileDeviceQuery(cid, bookmark.id, bookmark.siteId),
    enabled: inView && visible,
    refetchInterval: false,
  })
  const d = device.isError ? undefined : device.data
  const isVideo = isVideoDeviceType(types.nameOf(d?.deviceTypeId))
  const rt = useQuery({
    ...realtimeQuery(cid, d?.deviceSn ?? ''),
    enabled: inView && visible && !isVideo && !!d?.sensors.length,
    refetchInterval: false,
  })
  const sensor = d ? byChannel(d.sensors)[0] : undefined,
    reading = !isVideo && sensor ? readSensor(sensor, rt.data?.sensors) : null,
    online = deviceOnline(d, rt.data)
  return (
    <div ref={ref}>
      <Link
        className="h5-bookmark"
        to={`/h5/${cid}/devices?deviceId=${bookmark.id}${bookmark.siteId ? `&siteId=${bookmark.siteId}` : ''}`}
      >
        <div className="h5-row">
          <span className="h5-bookmark-icon">
            <Icon name={isVideo ? 'camera' : d?.sensors.length ? 'sensor' : 'devices'} size={18} />
          </span>
          {device.isError ? (
            <StatusTag tone="warning">暂不可用</StatusTag>
          ) : device.isPending ? (
            <StatusTag>加载中</StatusTag>
          ) : (
            <DeviceStatus online={online} />
          )}
        </div>
        <strong>{d?.name ?? bookmark.name}</strong>
        {reading ? (
          <>
            <div className="h5-reading">
              {reading.text}
              <small>{sensor?.unit}</small>
            </div>
            <small className="h5-muted">
              {reading.name}
              {online !== true ? ' · 上次上报' : ''}
              {rt.isError ? ' · 刷新失败' : ''}
            </small>
          </>
        ) : (
          <small className="h5-muted">
            {device.isError
              ? '请重试详情；失效设备可移除'
              : isVideo
                ? '视频监控'
                : d?.relays.length
                  ? `${d.relays.length} 路继电器`
                  : '查看设备详情'}
          </small>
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
  const cid = useCompanyId(),
    visible = useVisible(),
    { ref, inView } = useInView<HTMLElement>({ rootMargin: '120px' }),
    sensor = byChannel(device.sensors)[0],
    isVideo = isVideoDeviceType(typeName),
    track = !isVideo && !!sensor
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
  return (
    <article ref={ref} className="h5-device-item">
      <Link to={to} className="h5-device-main">
        <strong>{device.name}</strong>
        <small>
          {typeName} · SN {device.deviceSn}
          {shown ? (
            <>
              {' · '}
              {shown.name}{' '}
              <b>
                {shown.text}
                {sensor?.unit}
              </b>
            </>
          ) : null}
          {note ? ` · ${note}` : null}
        </small>
      </Link>
      <DeviceStatus online={deviceOnline(device, q.data)} />
      {device.status !== 'active' && (
        <StatusTag tone="warning">{device.status === 'fault' ? '故障' : '停用'}</StatusTag>
      )}
      <Button
        fill="none"
        className="h5-favorite-button"
        aria-pressed={favorite}
        aria-label={`${favorite ? '取消关注' : '关注'}${device.name}`}
        onClick={onFavorite}
      >
        <Icon name={favorite ? 'starFill' : 'star'} size={20} />
      </Button>
    </article>
  )
})

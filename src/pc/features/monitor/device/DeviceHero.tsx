import { AlertOutlined, AppstoreOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Tag } from 'antd'
import { Link } from 'react-router'
import { DEVICE_STATUS, EnumTag, OnlineTag } from '@/components/StatusTag'
import { formatUnprocessedCount, scopedUnprocessedCountQuery } from '@/features/alarm/api'
import type { AppDevice } from '@/features/device/api'
import type { DeviceType } from '@/features/dict/api'
import { isVideoDeviceType } from '@/features/telemetry/lib/realtime'
import { useCompanyId } from '@/hooks/session'
import { useScope } from '@/layouts/app/useScope'

/** 设备工作区页头：身份 (名称、类型、SN) + 状态 (在线、启用) + 未处理告警 (点击跳到告警记录) */
export function DeviceHero({
  device,
  type,
  online,
  meta,
  hideInterval,
}: {
  device: AppDevice
  type: DeviceType | undefined
  online: boolean
  /** 右侧补充信息 (如"更新于 8 秒前") */
  meta?: React.ReactNode
  /** 隐藏采集间隔 (视频监控) */
  hideInterval?: boolean
}) {
  const companyId = useCompanyId()
  const { siteId } = useScope()
  const isVideo = isVideoDeviceType(type?.name)
  const { data: alarm } = useQuery({
    ...scopedUnprocessedCountQuery(companyId, { deviceSn: device.deviceSn }),
    enabled: !isVideo,
  })
  const alarmCount = !isVideo && alarm ? formatUnprocessedCount(alarm) : null
  const alarmsLink = `/app/${companyId}/alarms?deviceSn=${encodeURIComponent(device.deviceSn)}${siteId ? `&siteId=${siteId}` : ''}`

  return (
    <div id="device-hero" className="flex flex-wrap items-center gap-4 rounded-lg bg-container px-5 py-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary-bg text-primary text-xl">
        {type?.iconUrl ? <img src={type.iconUrl} alt="" className="size-7 object-contain" /> : <AppstoreOutlined />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 truncate font-semibold text-fg text-lg">{device.name}</h2>
          <OnlineTag online={online} />
          {device.onlineState === 'fault' && <Tag color="error">损坏</Tag>}
          {device.status !== 'active' && <EnumTag value={device.status} defs={DEVICE_STATUS} />}
          {type && (
            <Tag variant="filled" className="m-0">
              {type.name}
            </Tag>
          )}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-fg-secondary text-sm">
          <span>
            SN <span className="font-mono text-fg">{device.deviceSn}</span>
          </span>
          {!isVideo && !hideInterval && device.readInterval > 0 && <span>采集间隔 {device.readInterval} 秒</span>}
          {meta}
        </div>
      </div>
      {!isVideo && alarmCount != null && (
        <Link
          to={alarmsLink}
          title="点击查看设备告警"
          className={`flex items-center gap-2 rounded-lg px-3 py-2 no-underline ${
            alarm?.count ? 'bg-danger/10 text-danger hover:bg-danger/15' : 'text-fg-tertiary hover:text-fg-secondary'
          }`}
        >
          <AlertOutlined />
          {alarm?.count ? (
            <span>
              <b className="text-lg tabular-nums">{alarmCount}</b> 条未处理告警
            </span>
          ) : (
            <span>暂无未处理告警</span>
          )}
        </Link>
      )}
    </div>
  )
}

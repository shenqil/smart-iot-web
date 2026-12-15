import { useQuery } from '@tanstack/react-query'
import { Card, Empty, Skeleton } from 'antd'
import { useState } from 'react'
import { type AppDevice, appSiteDevicesQuery } from '@/features/device/api'
import { HistoryPanel } from '@/features/telemetry/history/HistoryPanel'
import { byChannel } from '@/features/telemetry/lib/realtime'
import { useCompanyId } from '@/hooks/session'
import { useScope } from '@/layouts/app/useScope'

function HistoryContent({ device }: { device: AppDevice }) {
  const sensors = byChannel(device.sensors)
  const [channels, setChannels] = useState(() => sensors.map((s) => s.channel))
  return <HistoryPanel device={device} channels={channels} onChannelsChange={setChannels} />
}

/** 历史曲线 (FRONTEND_DESIGN §5.3)：针对普通设备的传感器通道历史数据进行流式下载与多图展现 */
export default function HistoryPage() {
  const { siteId, deviceSn } = useScope()
  const companyId = useCompanyId()
  const devices = useQuery({
    ...appSiteDevicesQuery(companyId, siteId ?? 0),
    enabled: Boolean(siteId && deviceSn),
  })
  const device = devices.data?.find((d) => d.deviceSn === deviceSn)
  const sensors = byChannel(device?.sensors)

  if (!siteId || !deviceSn) {
    return (
      <Card variant="borderless" className="layout-fill">
        <Empty description="请在左侧选择具体设备查看历史曲线" />
      </Card>
    )
  }

  if (devices.isPending) {
    return <Skeleton active className="rounded-lg bg-container p-5" />
  }

  if (!device) {
    return (
      <Card variant="borderless" className="layout-fill">
        <Empty description="设备不存在或已移出该园区" />
      </Card>
    )
  }

  if (sensors.length === 0) {
    return (
      <Card variant="borderless" className="layout-fill">
        <Empty description="该设备未配置传感器通道，无法查看历史曲线" />
      </Card>
    )
  }

  return <HistoryContent key={device.deviceSn} device={device} />
}

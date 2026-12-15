import { ExportOutlined, ReloadOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Spin } from 'antd'
import { useState } from 'react'
import { errorText, isApiError } from '@/api/errors'
import { cameraLiveQuery } from '@/features/camera/api'
import { EzvizPlayer } from '@/features/camera/EzvizPlayer'
import { PtzPanel } from '@/features/camera/PtzPanel'
import type { AppDevice } from '@/features/device/api'
import { useCompanyId } from '@/hooks/session'

/** 播放区域内的提示 (加载中 / 未配置 / 出错)，保持 16:9 */
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-md bg-[#1b2430] px-6 text-center text-white/70">
      {children}
    </div>
  )
}

/**
 * 实时画面 (不含云台)：萤石云摄像头用 EZUIKit 播放 (accessToken 由后端换取)；只配置了直播地址的用 <video> 直接播放
 * 数据端视频设备与大屏「实时监控」共用
 */
export function LiveView({ device }: { device: AppDevice }) {
  const companyId = useCompanyId()
  const live = useQuery(cameraLiveQuery(companyId, device.deviceSn))
  const v = live.data
  if (live.isPending)
    return (
      <Screen>
        <Spin />
        <span className="text-sm">正在获取播放地址…</span>
      </Screen>
    )
  if (live.isError) {
    const notConfigured = isApiError(live.error) && live.error.code === 'CAMERA_NOT_CONFIGURED'
    return (
      <Screen>
        <VideoCameraOutlined className="text-5xl text-white/40" />
        <div className="text-base text-white/80">{notConfigured ? '该设备还没有配置摄像头' : '无法播放'}</div>
        <div className="max-w-md text-sm">
          {notConfigured ? '请联系企业管理员在设备配置的"摄像头"页签中填写萤石云信息' : errorText(live.error)}
        </div>
        {!notConfigured && (
          <Button size="small" icon={<ReloadOutlined />} onClick={() => live.refetch()}>
            重试
          </Button>
        )}
      </Screen>
    )
  }
  if (v?.provider === 'ezviz' && v.accessToken) return <EzvizPlayer url={v.url} accessToken={v.accessToken} />
  if (v) return <UrlPlayer url={v.url} />
  return null
}

/**
 * 视频监控设备：实时画面 + 云台控制
 * 优化高度与自适应网格，使画面与控制面板在桌面端完整同屏展示，避免页面产生垂直滚动条
 */
export function VideoPanel({ device }: { device: AppDevice }) {
  const companyId = useCompanyId()
  // 与 LiveView 共用同一个查询 (缓存)，这里只读取云台能力
  const v = useQuery(cameraLiveQuery(companyId, device.deviceSn)).data
  const controls = v?.provider === 'ezviz' && (v.ptz || v.zoom)

  return (
    <Card variant="borderless" className="shadow-none">
      <div className={controls ? 'grid items-center gap-5 lg:grid-cols-[minmax(0,1fr)_260px]' : ''}>
        <div className="mx-auto flex w-full max-w-[calc((100vh-220px)*16/9)] items-center justify-center">
          <div className="aspect-video w-full max-h-[calc(100vh-220px)]">
            <LiveView device={device} />
          </div>
        </div>
        {controls && v && (
          <div className="flex flex-col justify-center rounded-lg border border-line border-solid bg-container px-3 py-3.5">
            <div className="mb-2.5 text-center font-medium text-fg text-sm">云台控制</div>
            <PtzPanel deviceSn={device.deviceSn} ptz={v.ptz} zoom={v.zoom} />
          </div>
        )}
      </div>
    </Card>
  )
}

/** 直播地址：浏览器能直接播放的 (如 Safari 的 HLS、MP4) 用 <video>，否则提示在新窗口打开 */
function UrlPlayer({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  if (failed)
    return (
      <Screen>
        <VideoCameraOutlined className="text-5xl text-white/40" />
        <div className="text-base text-white/80">当前浏览器无法直接播放该直播地址</div>
        <Button size="small" icon={<ExportOutlined />} href={url} target="_blank" rel="noreferrer">
          在新窗口打开
        </Button>
      </Screen>
    )
  return (
    <video
      src={url}
      controls
      autoPlay
      muted
      playsInline
      className="aspect-video w-full rounded-md bg-black"
      onError={() => setFailed(true)}
    />
  )
}

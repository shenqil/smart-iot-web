import { AimOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { type BaseLayerKind, DEFAULT_25D_PITCH, type FitPadding, type MapInstance, MapLegend } from '@shared/map'
import { useQuery } from '@tanstack/react-query'
import { App, ConfigProvider, Spin } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { alarmsQuery, formatCensusCount, unprocessedAlarmCountsQuery } from '@/features/alarm/api'
import { type AppDevice, appSiteDevicesQuery } from '@/features/device/api'
import { useDeviceTypes } from '@/features/dict/api'
import { appSiteSpatialQuery, appSitesQuery, type SiteView } from '@/features/site/api'
import { isVideoDeviceType, type Realtime } from '@/features/telemetry/lib/realtime'
import { realtimeQuery } from '@/features/telemetry/realtime/api'
import { useCompanyId, useCurrentCompany } from '@/hooks/session'
import { screenTheme } from '@/pc/theme'
import { CameraCard } from './CameraCard'
import { DeviceInfoCard, OperationsCard, RealtimeCard, RelayCard, TrendCard, useRelayUnlock } from './DeviceCards'
import { computeLayout, fitScreen, HEADER_H, type ScreenLayout } from './layout'
import { NodeUsageCard } from './NodeUsageCard'
import { ScreenHeader } from './ScreenHeader'
import { fitSite, ScreenMap, type ScreenMapPoint } from './ScreenMap'
import { AlarmCard, DeviceTypeCard, KpiBar, WeatherSiteCard } from './SiteCards'
import './screen.css'

/** 长时间运行释放内存：每 6 小时刷新页面 (FRONTEND_DESIGN §5.7) */
const RELOAD_MS = 6 * 3600_000

function readViewport() {
  return { w: document.body.clientWidth, h: document.body.clientHeight }
}

function useViewport() {
  const [size, setSize] = useState(readViewport)
  useEffect(() => {
    const on = () => setSize(readViewport)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return { ...size, ...fitScreen(size.w, size.h) }
}

/**
 * 数据大屏 (FRONTEND_DESIGN §5.7) `/screen/:companyId?siteId&deviceSn`
 * - 地图铺满页面；面板按 1920 × 1080 设计稿等比缩放后叠在地图上，画布随屏幕比例伸缩，卡片贴住左、右、下边
 * - 左栏 (园区) 与「设备信息」固定；其余卡片按当前设备的通道配置与园区有无摄像头编排 (layout.ts)
 */
export default function ScreenPage() {
  return (
    <ConfigProvider theme={screenTheme}>
      <App className="h-full">
        <ScreenBody />
      </App>
    </ConfigProvider>
  )
}

function ScreenBody() {
  const companyId = useCompanyId()
  const company = useCurrentCompany()
  const [params, setParams] = useSearchParams()
  const vp = useViewport()
  const mapRef = useRef<MapInstance | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [layer, setLayer] = useState<BaseLayerKind>('img')
  const [is3D, setIs3D] = useState(true)
  const [cameraId, setCameraId] = useState<string | null>(null)
  // 地图气泡：默认不显示，点击地图上的设备后显示
  const [bubbleId, setBubbleId] = useState<string | null>(null)
  const unlock = useRelayUnlock()

  useEffect(() => {
    const t = window.setTimeout(() => window.location.reload(), RELOAD_MS)
    return () => clearTimeout(t)
  }, [])

  // 园区：URL 指定的 › 第一个运营中的 › 第一个
  const sitesQ = useQuery(appSitesQuery(companyId))
  const sites = sitesQ.data ?? []
  const site =
    sites.find((s) => s.id === Number(params.get('siteId'))) ?? sites.find((s) => s.status === 'active') ?? sites[0]
  const siteId = site?.id ?? 0

  const types = useDeviceTypes()
  const typeName = (d: AppDevice) => types.nameOf(d.deviceTypeId)
  const typeIcon = (d: AppDevice) =>
    d.deviceTypeId != null ? types.byId.get(d.deviceTypeId)?.iconUrl || undefined : undefined
  const isCamera = (d: AppDevice) => isVideoDeviceType(typeName(d))

  const devicesQ = useQuery({ ...appSiteDevicesQuery(companyId, siteId), enabled: Boolean(site) })
  const spatialQ = useQuery({ ...appSiteSpatialQuery(companyId, siteId), enabled: Boolean(site) })
  const devices = devicesQ.data ?? []
  const cameras = devices.filter(isCamera)
  const candidates = devices.filter((d) => !isCamera(d))
  // 当前设备：URL 指定的 › 第一个 (摄像头不参与切换，在「实时监控」里看)
  const device = candidates.find((d) => d.deviceSn === params.get('deviceSn')) ?? candidates[0]

  const censusQ = useQuery({
    ...unprocessedAlarmCountsQuery(companyId, site ? { siteId: site.id, levels: true } : {}),
    enabled: Boolean(site),
  })
  const alarmsQ = useQuery({
    ...alarmsQuery(companyId, { siteId, processed: 'false', pageSize: 20 }),
    enabled: Boolean(site),
    refetchInterval: 30_000,
    meta: { silent: true },
  })
  const censusSite = censusQ.data?.sites[0]
  const deviceAlarm = new Map<string, number>()
  for (const d of censusSite?.devices ?? []) deviceAlarm.set(d.deviceSn, d.count)
  const siteTotal = censusQ.data
    ? { count: censusSite?.count ?? 0, capped: (censusSite?.count ?? 0) >= 100 }
    : undefined
  const levels = censusQ.data
    ? [1, 2, 3, 4].map((level) => {
        const count = censusSite?.levels?.find((l) => l.level === level)?.count ?? 0
        return { count, capped: count >= 100 }
      })
    : undefined

  const hasSensors = Boolean(device?.sensors?.length)
  const hasRelays = Boolean(device?.relays?.length)
  const rtQ = useQuery({
    ...realtimeQuery(companyId, device?.deviceSn ?? ''),
    enabled: Boolean(device) && (hasSensors || hasRelays),
    refetchInterval: 10_000,
  })
  const realtime = rtQ.data

  const plan = computeLayout(vp.width, vp.height, {
    sensors: hasSensors,
    relays: hasRelays,
    cameras: cameras.length > 0,
  })

  const select = (next: { siteId?: number; deviceSn?: string }) =>
    setParams(
      () => {
        const p = new URLSearchParams()
        const sid = next.siteId ?? siteId
        if (sid) p.set('siteId', String(sid))
        if (next.deviceSn) p.set('deviceSn', next.deviceSn)
        return p
      },
      { replace: true },
    )

  const title = site ? `${site.name}智慧物联监测平台` : '智慧物联监测平台'
  useEffect(() => {
    document.title = `${title} · 数据大屏`
  }, [title])

  // 地图视野避开面板 (视口像素)
  const s = vp.scale
  const padding: FitPadding = {
    left: (plan.mapSafe.left + 24) * s,
    top: (plan.mapSafe.top + 70) * s,
    right: (plan.width - plan.mapSafe.right + 24) * s,
    bottom: plan.bottomTop != null ? (plan.height - plan.bottomTop + 32) * s : 90 * s,
  }
  const points: ScreenMapPoint[] = devices.flatMap((d) =>
    d.longitude != null && d.latitude != null
      ? [
          {
            ...d,
            id: d.deviceSn,
            longitude: d.longitude,
            latitude: d.latitude,
            alarms: deviceAlarm.get(d.deviceSn) ?? 0,
            typeName: typeName(d),
            iconUrl: typeIcon(d),
          },
        ]
      : [],
  )
  const online = devices.filter((d) => d.online).length
  const backTo = `/app/${companyId}/monitor${site ? `?siteId=${site.id}${device ? `&deviceSn=${encodeURIComponent(device.deviceSn)}` : ''}` : ''}`
  const recordsLink = `/app/${companyId}/operations${site ? `?siteId=${site.id}${device ? `&deviceSn=${encodeURIComponent(device.deviceSn)}` : ''}` : ''}`
  const ctlTop = plan.bottomTop != null ? plan.bottomTop - 50 : plan.height - 20 - 40

  return (
    <div className="screen-root">
      {site && (
        <div className="screen-map">
          <ScreenMap
            mapRef={mapRef}
            layer={layer}
            initialPitch={DEFAULT_25D_PITCH}
            onPitchChange={(p) => setIs3D(p >= 15)}
            site={site}
            spatial={spatialQ.data}
            spatialReady={!spatialQ.isPending}
            devicesReady={!devicesQ.isPending}
            points={points}
            selectedId={device?.deviceSn ?? null}
            isCamera={(sn) => cameras.some((c) => c.deviceSn === sn)}
            onPick={(sn) => {
              select({ deviceSn: sn })
              setBubbleId(sn)
            }}
            onPickCamera={(sn) => {
              setCameraId(sn)
              setBubbleId(sn)
            }}
            padding={padding}
            bubbleId={bubbleId}
            onBubbleClose={() => setBubbleId(null)}
            renderBubble={(p) => <Bubble point={p} />}
          />
        </div>
      )}
      <div className="screen-header-bg" style={{ height: HEADER_H * s }} />
      <div
        ref={stageRef}
        className="screen-stage"
        style={{ width: plan.width, height: plan.height, transform: `scale(${s})` }}
      >
        {/* 下拉、提示等弹层挂在画布里，与卡片一起缩放 */}
        <ConfigProvider getPopupContainer={() => stageRef.current ?? document.body}>
          <ScreenHeader
            companyName={company?.name ?? ''}
            sites={sites}
            siteId={site?.id ?? null}
            onSiteChange={(id) => {
              setBubbleId(null)
              select({ siteId: id })
            }}
            title={title}
            backTo={backTo}
            width={plan.width}
          />
          {sitesQ.isPending ? (
            <Center plan={plan}>
              <Spin size="large" />
              <span>正在加载大屏数据…</span>
            </Center>
          ) : !site ? (
            <Center plan={plan}>
              <span className="text-[18px] text-white">该企业还没有园区</span>
              <Link to={`/app/${companyId}/monitor`}>返回数据端</Link>
            </Center>
          ) : (
            <SiteStage
              key={site.id}
              site={site}
              devices={devices}
              cameras={cameras}
              candidates={candidates}
              device={device}
              realtime={realtime}
              realtimeFailed={rtQ.isError}
              plan={plan}
              alarms={alarmsQ.data?.records}
              alarmsPending={alarmsQ.isPending}
              alarmsFailed={alarmsQ.isError && !alarmsQ.data}
              onRetry={() => {
                void alarmsQ.refetch()
                void censusQ.refetch()
              }}
              deviceAlarm={deviceAlarm}
              siteTotal={siteTotal}
              levels={levels}
              censusFailed={censusQ.isError && !censusQ.data}
              online={online}
              typeName={typeName}
              typeIcon={typeIcon}
              cameraId={cameraId}
              onCamera={setCameraId}
              onDevice={(sn) => {
                setBubbleId(null)
                select({ deviceSn: sn })
              }}
              onAlarmPick={(sn) => {
                if (candidates.some((d) => d.deviceSn === sn)) select({ deviceSn: sn })
                else if (cameras.some((c) => c.deviceSn === sn)) setCameraId(sn)
              }}
              unlock={unlock}
              recordsLink={recordsLink}
            />
          )}
          {site && (
            <>
              <MapLegend
                theme="dark"
                items={['online', 'offline', 'alarm', 'selected', 'cluster']}
                className="absolute"
                style={{ left: plan.mapSafe.left + 12, top: ctlTop, padding: '8px 14px' }}
              />
              <div
                className="absolute flex gap-1.5"
                style={{ left: plan.mapSafe.right - 12, top: ctlTop, transform: 'translateX(-100%)' }}
              >
                {(['img', 'vec'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    className={`screen-btn ${layer === l ? 'is-active' : 'is-quiet'}`}
                    style={{ height: 32, fontSize: 12, background: layer === l ? undefined : 'var(--sc-panel)' }}
                    onClick={() => setLayer(l)}
                    aria-pressed={layer === l}
                  >
                    {l === 'img' ? '影像' : '矢量'}
                  </button>
                ))}
                <button
                  type="button"
                  className={`screen-btn ${is3D ? 'is-active' : 'is-quiet'}`}
                  style={{ height: 32, fontSize: 12, background: is3D ? undefined : 'var(--sc-panel)' }}
                  onClick={() => {
                    const target = is3D
                      ? 0
                      : spatialQ.data?.camera?.pitch && spatialQ.data.camera.pitch >= 15
                        ? spatialQ.data.camera.pitch
                        : DEFAULT_25D_PITCH
                    setIs3D(!is3D)
                    mapRef.current?.easeTo({ pitch: target, duration: 400 })
                  }}
                  aria-pressed={is3D}
                  title="切换 2.5D 立体倾斜视角 / 2D 平面俯视"
                >
                  2.5D
                </button>
                <button
                  type="button"
                  className="screen-btn is-quiet"
                  style={{ width: 32, height: 32, padding: 0, background: 'var(--sc-panel)' }}
                  aria-label="放大"
                  onClick={() => mapRef.current?.zoomIn()}
                >
                  <PlusOutlined />
                </button>
                <button
                  type="button"
                  className="screen-btn is-quiet"
                  style={{ width: 32, height: 32, padding: 0, background: 'var(--sc-panel)' }}
                  aria-label="缩小"
                  onClick={() => mapRef.current?.zoomOut()}
                >
                  <MinusOutlined />
                </button>
                <button
                  type="button"
                  className="screen-btn is-quiet"
                  style={{ width: 32, height: 32, padding: 0, background: 'var(--sc-panel)' }}
                  aria-label="复位视野"
                  title="复位视野"
                  onClick={() =>
                    mapRef.current &&
                    fitSite(mapRef.current, site, spatialQ.data, points, padding, is3D ? DEFAULT_25D_PITCH : 0)
                  }
                >
                  <AimOutlined />
                </button>
              </div>
            </>
          )}
        </ConfigProvider>
      </div>
    </div>
  )
}

function Center({ plan, children }: { plan: ScreenLayout; children: React.ReactNode }) {
  return (
    <div
      className="absolute flex flex-col items-center justify-center gap-3 text-[14px] text-[var(--sc-text-2)]"
      style={{ left: 0, top: HEADER_H, width: plan.width, height: plan.height - HEADER_H }}
    >
      {children}
    </div>
  )
}

/** 一个园区下的全部卡片 (切换园区时整体重建，淡入) */
function SiteStage({
  site,
  devices,
  cameras,
  candidates,
  device,
  realtime,
  realtimeFailed,
  plan,
  alarms,
  alarmsPending,
  alarmsFailed,
  onRetry,
  deviceAlarm,
  siteTotal,
  levels,
  censusFailed,
  online,
  typeName,
  typeIcon,
  cameraId,
  onCamera,
  onDevice,
  onAlarmPick,
  unlock,
  recordsLink,
}: {
  site: SiteView
  devices: AppDevice[]
  cameras: AppDevice[]
  candidates: AppDevice[]
  device: AppDevice | undefined
  realtime: Realtime | undefined
  realtimeFailed: boolean
  plan: ScreenLayout
  alarms: Parameters<typeof AlarmCard>[0]['alarms']
  alarmsPending: boolean
  alarmsFailed: boolean
  onRetry: () => void
  deviceAlarm: Map<string, number>
  siteTotal: { count: number; capped: boolean } | undefined
  levels: Parameters<typeof AlarmCard>[0]['levels']
  censusFailed: boolean
  online: number
  typeName: (d: AppDevice) => string
  typeIcon: (d: AppDevice) => string | undefined
  cameraId: string | null
  onCamera: (sn: string) => void
  onDevice: (sn: string) => void
  onAlarmPick: (deviceSn: string) => void
  unlock: ReturnType<typeof useRelayUnlock>
  recordsLink: string
}) {
  return (
    <>
      <WeatherSiteCard site={site} devices={devices.length} cameras={cameras.length} rect={plan.fixed.weather} />
      <DeviceTypeCard devices={devices} typeName={typeName} rect={plan.fixed.deviceTypes} />
      <AlarmCard
        total={siteTotal}
        levels={levels}
        censusFailed={censusFailed}
        alarms={alarms}
        alarmsPending={alarmsPending}
        alarmsFailed={alarmsFailed}
        onRetry={onRetry}
        onPick={onAlarmPick}
        rect={plan.fixed.alarms}
      />
      <KpiBar
        total={devices.length}
        online={online}
        alarms={siteTotal}
        failed={censusFailed}
        left={plan.width / 2}
        top={HEADER_H + 16}
      />
      <DeviceInfoCard
        rect={plan.fixed.deviceInfo}
        device={device}
        candidates={candidates}
        onChange={onDevice}
        typeName={device ? typeName(device) : ''}
        typeIcon={device ? typeIcon(device) : undefined}
        siteName={site.name}
        realtime={realtime}
        alarms={device ? (deviceAlarm.get(device.deviceSn) ?? 0) : 0}
      />
      {plan.right.map(({ card, rect }) =>
        card === 'camera' ? (
          <CameraCard key="camera" cameras={cameras} cameraId={cameraId} onChange={onCamera} rect={rect} />
        ) : card === 'cpu' || card === 'memory' ? (
          <NodeUsageCard key={card} metric={card} rect={rect} />
        ) : !device ? null : card === 'realtime' ? (
          <RealtimeCard
            key={`rt-${device.deviceSn}`}
            device={device}
            realtime={realtime}
            failed={realtimeFailed}
            rect={rect}
          />
        ) : (
          <OperationsCard key={`ops-${device.deviceSn}`} device={device} rect={rect} />
        ),
      )}
      {device &&
        plan.bottom.map(({ card, rect }) =>
          card === 'trend' ? (
            <TrendCard key={`trend-${device.deviceSn}`} device={device} rect={rect} />
          ) : (
            <RelayCard
              key={`relay-${device.deviceSn}`}
              device={device}
              realtime={realtime}
              rect={rect}
              unlock={unlock}
              recordsLink={plan.omitted.includes('operations') ? recordsLink : undefined}
            />
          ),
        )}
    </>
  )
}

/** 地图气泡 (点击设备后显示)：名称、是否在线、未处理告警数 */
function Bubble({ point }: { point: ScreenMapPoint }) {
  const isVideo = isVideoDeviceType(point.typeName)
  const isOnline = point.online
  return (
    <div className="min-w-[160px] max-w-[260px]">
      <div className="truncate font-bold text-[14px]" title={point.name}>
        {point.name}
      </div>
      <div className="mt-1.5 flex items-center gap-3 whitespace-nowrap text-[13px]">
        <span className={isOnline ? 'text-[#67e8f9]' : 'text-[#cbd5e1]'}>{isOnline ? '● 在线' : '○ 离线'}</span>
        {!isVideo &&
          (point.alarms > 0 ? (
            <span className="text-[#fca5a5]">⚠ {formatCensusCount(point.alarms)} 条告警</span>
          ) : (
            <span className="text-[var(--sc-text-3)]">无告警</span>
          ))}
      </div>
    </div>
  )
}

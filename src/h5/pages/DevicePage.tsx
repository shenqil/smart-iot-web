import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { byChannel, isVideoDeviceType, readSensor } from '@shared/telemetry/lib/realtime'
import { realtimeQuery } from '@shared/telemetry/realtime/api'
import { useReadingTrail } from '@shared/telemetry/realtime/useReadingTrail'
import { useQuery } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { mobileDeviceQuery } from '../api'
import { DeviceStatus, deviceOnline } from '../components/DeviceStatus'
import { positiveId } from '../filters'
import { preferenceKey, useMobilePreferences } from '../preferences'
import { Empty, Failure, Loading, LocalErrorBoundary, Notice, Page, useVisible } from '../ui'
import { DeviceMeta } from './DeviceMeta'
import { DeviceSwitcher } from './DeviceSwitcher'
import { deviceWorkspaceTabs, resolveDeviceTab } from './deviceTabs'
import { RealtimePanel } from './RealtimePanel'
import RelayPanel from './RelayPanel'

const Analysis = lazy(() => import('./AnalysisPanel'))
const Video = lazy(() => import('./VideoPanel'))

export default function DevicePage({ id }: { id: number }) {
  const cid = useCompanyId(),
    me = useMe(),
    [params, setParams] = useSearchParams(),
    siteId = positiveId(params.get('siteId')),
    visible = useVisible(),
    device = useQuery({ ...mobileDeviceQuery(cid, id, siteId), enabled: visible, refetchInterval: 30_000 }),
    d = device.data
  const sites = useQuery(appSitesQuery(cid)),
    types = useDeviceTypes(),
    [switching, setSwitching] = useState(false),
    [filterAction, setFilterAction] = useState<ReactNode>(null)
  const isVideo = isVideoDeviceType(types.nameOf(d?.deviceTypeId))
  const tabs = deviceWorkspaceTabs(d, isVideo),
    active = isVideo ? 'video' : resolveDeviceTab(params.get('tab'), tabs)
  const rt = useQuery({
      ...realtimeQuery(cid, d?.deviceSn ?? ''),
      enabled:
        visible &&
        !isVideo &&
        !!d &&
        ((active === 'realtime' && d.sensors.length > 0) || (active === 'control' && d.relays.length > 0)),
    }),
    now = useNow(10_000)
  const prefs = useMobilePreferences(),
    entry = prefs.entries[preferenceKey(me.id, cid)],
    fav = entry?.favorites.some((x) => x.id === id),
    base = `/h5/${cid}`
  const visitedId = device.data?.id,
    visitedName = device.data?.name
  useEffect(() => {
    if (visitedId && visitedName)
      useMobilePreferences.getState().visit(me.id, cid, { id: visitedId, name: visitedName, siteId })
  }, [visitedId, visitedName, me.id, cid, siteId])
  const online = deviceOnline(d, rt.data),
    stale = !!(
      online &&
      rt.data?.sensorsAt &&
      d &&
      now - Date.parse(rt.data.sensorsAt) > Math.max(60, d.readInterval * 3) * 1000
    )
  const sensors = byChannel(d?.sensors ?? [])
  const trail = useReadingTrail(rt.data?.sensors, rt.data?.sensorsAt)
  const outOfRange = sensors
    .map((sensor) => readSensor(sensor, rt.data?.sensors))
    .filter((reading) => reading.state === 'over' || reading.state === 'under').length
  const detailTo = `${base}/device-info?deviceId=${id}`
  const scope = `${siteId ? `&siteId=${siteId}` : ''}`
  const toggleFavorite = () => {
    if (d) prefs.toggle(me.id, cid, { id: d.id, name: d.name, siteId })
  }
  return (
    <Page
      title={
        <>
          <span className="h5-title-label">{d?.name ?? '设备'}</span>
          <DeviceStatus online={online} />
        </>
      }
      titleClick={() => setSwitching(true)}
      right={active === 'history' || active === 'comparison' ? filterAction : undefined}
      tabs={tabs.length ? tabs : undefined}
      tabBar="bottom"
      tab={active}
      onTab={(next) =>
        setParams(
          (old) => {
            const query = new URLSearchParams(old)
            query.set('tab', next)
            return query
          },
          { replace: true },
        )
      }
    >
      {device.isPending ? (
        <Loading />
      ) : device.isError ? (
        <Failure error={device.error} retry={() => void device.refetch()} />
      ) : (
        d && (
          <>
            <DeviceMeta
              siteName={siteId ? (sites.data?.find((site) => site.id === siteId)?.name ?? '当前园区') : undefined}
              deviceSn={d.deviceSn}
              status={d.status}
              favorite={!!fav}
              onFavorite={toggleFavorite}
              detailTo={detailTo}
              alarmsTo={`${base}/alarms?deviceId=${id}${scope}`}
              recordsTo={`${base}/operations?deviceId=${id}${scope}`}
            />
            {isVideo ? (
              <LocalErrorBoundary fallbackTitle="视频监控加载异常">
                <Suspense fallback={<Loading />}>
                  <Video key={d.id} device={d} />
                </Suspense>
              </LocalErrorBoundary>
            ) : active === 'history' || active === 'comparison' ? (
              <LocalErrorBoundary fallbackTitle="图表组件加载异常">
                <Suspense fallback={<Loading />}>
                  <Analysis key={d.id} device={d} mode={active} onFilter={setFilterAction} />
                </Suspense>
              </LocalErrorBoundary>
            ) : active === 'control' ? (
              <>
                {online === false && <Notice>设备离线，离线期间不能控制。</Notice>}
                <RelayPanel
                  key={d.id}
                  device={d}
                  realtime={rt.data}
                  realtimeError={rt.isError}
                  recordsTo={`${base}/operations?deviceId=${id}${scope}`}
                />
              </>
            ) : sensors.length ? (
              <RealtimePanel
                sensors={sensors}
                values={rt.data?.sensors ?? undefined}
                trail={trail}
                online={online}
                stale={stale}
                updatedAt={rt.data?.sensorsAt ?? undefined}
                now={now}
                isError={rt.isError}
                hasData={!!rt.data}
                isFetching={rt.isFetching}
                outOfRange={outOfRange}
                alarmsTo={`${base}/alarms?deviceId=${id}${scope}`}
                onRefresh={async () => {
                  await rt.refetch()
                }}
              />
            ) : (
              <Empty title="尚未配置传感器、继电器或摄像头">请联系企业管理员配置通道</Empty>
            )}
          </>
        )
      )}
      <DeviceSwitcher open={switching} close={() => setSwitching(false)} currentId={id} siteId={siteId} />
    </Page>
  )
}

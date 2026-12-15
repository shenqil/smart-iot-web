import { useDeviceTypes } from '@shared/api/dict'
import { relayLinksKey } from '@shared/api/relay'
import { byChannel, isVideoDeviceType, readSensor } from '@shared/telemetry/lib/realtime'
import { realtimeQuery } from '@shared/telemetry/realtime/api'
import { useReadingTrail } from '@shared/telemetry/realtime/useReadingTrail'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { mobileDeviceQuery } from '../api'
import { DeviceStatus, deviceOnline } from '../components/DeviceStatus'
import { deviceTileStyle } from '../deviceCards'
import { positiveId } from '../filters'
import { preferenceKey, useMobilePreferences } from '../preferences'
import {
  Card,
  Empty,
  Failure,
  Icon,
  Loading,
  LocalErrorBoundary,
  Notice,
  Page,
  PullRefresh,
  StatusTag,
  useVisible,
} from '../ui'
import { DeviceMeta } from './DeviceMeta'
import { DeviceSwitcher } from './DeviceSwitcher'
import { deviceWorkspaceTabs, resolveDeviceTab } from './deviceTabs'
import { RealtimePanel } from './RealtimePanel'
import RelayPanel from './RelayPanel'

const Analysis = lazy(() => import('./AnalysisPanel'))
const Video = lazy(() => import('./VideoPanel'))

export default function DevicePage({ deviceSn }: { deviceSn: string }) {
  const cid = useCompanyId()
  const me = useMe()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [refreshTick, setRefreshTick] = useState(0)
  const historyRefresh = useRef<(() => Promise<void>) | null>(null)
  const siteId = positiveId(params.get('siteId'))
  const visible = useVisible()
  const device = useQuery({ ...mobileDeviceQuery(cid, deviceSn, siteId), enabled: visible, refetchInterval: 30_000 })
  const d = device.data
  const types = useDeviceTypes()
  const [switching, setSwitching] = useState(false)
  const [filterAction, setFilterAction] = useState<ReactNode>(null)

  const typeName = types.nameOf(d?.deviceTypeId)
  const isVideo = isVideoDeviceType(typeName)
  const tabs = deviceWorkspaceTabs(d, isVideo)
  const active = isVideo ? 'video' : resolveDeviceTab(params.get('tab'), tabs)

  const rt = useQuery({
    ...realtimeQuery(cid, d?.deviceSn ?? deviceSn),
    enabled:
      visible &&
      !isVideo &&
      !!d &&
      ((active === 'realtime' && d.sensors.length > 0) || (active === 'control' && d.relays.length > 0)),
  })
  const now = useNow(10_000)

  const prefs = useMobilePreferences()
  const entry = prefs.entries[preferenceKey(me.id, cid)]
  const fav = entry?.favorites.some((x) => x.deviceSn === deviceSn) ?? false
  const base = `/h5/${cid}`

  const visitedSn = d?.deviceSn
  const visitedName = d?.name
  useEffect(() => {
    if (visitedSn && visitedName) {
      useMobilePreferences.getState().visit(me.id, cid, { deviceSn: visitedSn, name: visitedName, siteId })
    }
  }, [visitedSn, visitedName, me.id, cid, siteId])

  const online = deviceOnline(d, rt.data)
  const stale = !!(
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

  const encodedSn = encodeURIComponent(deviceSn)
  const detailTo = `${base}/device-info?deviceSn=${encodedSn}`
  const scope = siteId ? `&siteId=${siteId}` : ''
  const toggleFavorite = () => {
    if (d) prefs.toggle(me.id, cid, { deviceSn: d.deviceSn, name: d.name, siteId })
  }
  const bindHistoryRefresh = useCallback((run: (() => Promise<void>) | null) => {
    historyRefresh.current = run
  }, [])

  const refresh = async () => {
    const jobs: Promise<unknown>[] = [device.refetch()]
    if (d && !isVideo && (d.sensors.length > 0 || d.relays.length > 0)) jobs.push(rt.refetch())
    if (d && d.relays.length > 0) jobs.push(qc.invalidateQueries({ queryKey: relayLinksKey(cid, d.deviceSn) }))
    if (d && active === 'comparison') {
      jobs.push(qc.invalidateQueries({ queryKey: ['app', cid, 'devices', 'comparison', d.deviceSn] }))
    }
    if (active === 'history' && historyRefresh.current) jobs.push(historyRefresh.current())
    await Promise.all(jobs)
    setRefreshTick((tick) => tick + 1)
  }

  const tile = deviceTileStyle(typeName)

  const titleText = d ? `${d.name}(${d.deviceSn})` : deviceSn

  return (
    <Page
      title={titleText}
      pageTitle={titleText}
      scrolledAction={
        d ? (
          <button
            type="button"
            className="lg-icon-btn"
            aria-label="切换设备"
            title="切换设备"
            onClick={() => setSwitching(true)}
          >
            <Icon name="switch" size={19} />
          </button>
        ) : undefined
      }
      tabs={tabs.length > 1 ? tabs : undefined}
      tab={active}
      tabBar="bottom"
      onTab={(next) => {
        setParams(
          (old) => {
            const p = new URLSearchParams(old)
            p.set('tab', next)
            return p
          },
          { replace: true },
        )
        window.scrollTo(0, 0)
      }}
    >
      <PullRefresh onRefresh={refresh}>
        {device.isPending ? (
          <Loading />
        ) : device.isError ? (
          <Failure error={device.error} retry={() => void device.refetch()} />
        ) : !d ? (
          <Card>
            <Empty title="设备不存在或无权访问" icon="devices" />
          </Card>
        ) : (
          <>
            <Card>
              <div className="lg-row">
                <span className="lg-tile lg-tile-lg" style={{ background: tile.bg }}>
                  <Icon name={tile.icon} size={24} />
                </span>
                <div className="lg-grow">
                  <div className="lg-row" style={{ gap: 8 }}>
                    <span className="lg-ellipsis" style={{ fontSize: 18, fontWeight: 850 }}>
                      {d.name}
                    </span>
                    <DeviceStatus online={online} onlineState={d.onlineState} />
                    {d.status !== 'active' && <StatusTag tone="warning">停用</StatusTag>}
                  </div>
                  <div className="lg-list-sub lg-ellipsis">
                    {typeName} · <span style={{ fontFamily: 'monospace' }}>SN {d.deviceSn}</span>
                  </div>
                </div>
              </div>
              <DeviceMeta
                favorite={fav}
                onFavorite={toggleFavorite}
                detailTo={detailTo}
                alarmsTo={`${base}/alarm-list?deviceSn=${encodedSn}${scope}&processed=false`}
                recordsTo={`${base}/operations?deviceSn=${encodedSn}${scope}`}
                extraAction={filterAction}
                onSwitch={() => setSwitching(true)}
              />
            </Card>

            {d.onlineState === 'fault' && (
              <Notice tone="danger">设备已被系统标记为损坏（通道规格不匹配），请检查硬件后联系管理员。</Notice>
            )}
            {d.status === 'inactive' && <Notice tone="warning">设备已停用，仅展示历史记录。</Notice>}

            {isVideo ? (
              <LocalErrorBoundary fallbackTitle="视频组件加载异常">
                <Suspense fallback={<Loading />}>
                  <Video device={d} />
                </Suspense>
              </LocalErrorBoundary>
            ) : active === 'realtime' ? (
              <RealtimePanel
                sensors={sensors}
                values={rt.data?.sensors ?? undefined}
                trail={trail}
                online={online}
                stale={stale}
                updatedAt={rt.data?.sensorsAt ?? undefined}
                now={now}
                isError={rt.isError}
                hasData={Boolean(rt.data)}
                outOfRange={outOfRange}
              />
            ) : active === 'control' ? (
              <RelayPanel device={d} realtime={rt.data} realtimeError={rt.isError} refreshTick={refreshTick} />
            ) : active === 'history' || active === 'comparison' ? (
              <LocalErrorBoundary fallbackTitle="图表组件加载异常">
                <Suspense fallback={<Loading />}>
                  <Analysis
                    device={d}
                    mode={active}
                    onFilter={setFilterAction}
                    bindRefresh={active === 'history' ? bindHistoryRefresh : undefined}
                  />
                </Suspense>
              </LocalErrorBoundary>
            ) : (
              <Card>
                <Empty title="该设备未配置传感器或继电器通道" icon="devices" />
              </Card>
            )}
          </>
        )}
      </PullRefresh>

      <DeviceSwitcher open={switching} close={() => setSwitching(false)} currentSn={deviceSn} siteId={siteId} />
    </Page>
  )
}

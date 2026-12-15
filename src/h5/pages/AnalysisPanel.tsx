import type { AppDevice } from '@shared/api/device'
import { dailyComparisonQuery, monthlyComparisonQuery } from '@shared/telemetry/comparison/api'
import { earliestDate } from '@shared/telemetry/export/timeRange'
import { downloadHistory, HISTORY_POINTS, mergeWindow, toSeries } from '@shared/telemetry/history'
import { channelColor } from '@shared/telemetry/lib/channelColor'
import { dailySeries, hourlySeries } from '@shared/telemetry/lib/comparison'
import { byChannel, channelName } from '@shared/telemetry/lib/realtime'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { errorText } from '@/api/errors'
import { useCompanyId } from '@/hooks/session'
import { type ECharts, type ECOption, useECharts } from '@/hooks/useECharts'
import { BIZ_TZ, bizNow, dayjs } from '@/lib/time'
import { comparisonDate, parseBizTime, validateRange } from '../analysisRange'
import { Card, Empty, Failure, FilterOptions, Icon, Loading, Sheet, mobileToast as Toast } from '../ui'

type Series = Map<number, [number, number][]>
type Phase = 'loading' | 'ready' | 'error'
const EMPTY_POINTS: [number, number][] = []
export default function AnalysisPanel({
  device,
  mode,
  onFilter,
  bindRefresh,
}: {
  device: AppDevice
  mode: 'history' | 'comparison'
  /** 把筛选按钮交给顶栏；不传时按钮留在面板里，供测试使用。 */
  onFilter?: (node: ReactNode) => void
  /** 登记历史曲线的下拉刷新。离开历史页时传 null。 */
  bindRefresh?: (run: (() => Promise<void>) | null) => void
}) {
  const [params, setParams] = useSearchParams(),
    sensors = byChannel(device.sensors),
    [open, setOpen] = useState(false)
  const channels =
    params
      .get('channels')
      ?.split(',')
      .map(Number)
      .filter((n) => sensors.some((s) => s.channel === n)) ?? sensors.slice(0, 2).map((s) => s.channel)
  const valid = [...new Set(channels)],
    [draft, setDraft] = useState(valid),
    [start, setStart] = useState(() => params.get('start') ?? bizNow().startOf('day').format('YYYY-MM-DDTHH:mm')),
    [end, setEnd] = useState(() => params.get('end') ?? bizNow().format('YYYY-MM-DDTHH:mm'))
  const [initialRange] = useState(() => ({
    start: params.get('start') ?? bizNow().startOf('day').format('YYYY-MM-DDTHH:mm'),
    end: params.get('end') ?? bizNow().format('YYYY-MM-DDTHH:mm'),
  }))
  const rangeStart = params.get('start') ?? initialRange.start,
    rangeEnd = params.get('end') ?? initialRange.end
  const period = params.get('period') === 'month' ? 'month' : 'day',
    date = comparisonDate(params.get('date')),
    month = comparisonDate(params.get('month'), true),
    overlay = params.get('overlay') !== 'false'
  const [historyPreset, setHistoryPreset] = useState('custom'),
    [draftPeriod, setDraftPeriod] = useState(period),
    [draftDate, setDraftDate] = useState(date),
    [draftMonth, setDraftMonth] = useState(month),
    [draftOverlay, setDraftOverlay] = useState(overlay)
  const patch = (values: Record<string, string>) =>
    setParams(
      (old) => {
        const p = new URLSearchParams(old)
        for (const [k, v] of Object.entries(values)) p.set(k, v)
        return p
      },
      { replace: true },
    )
  const apply = () => {
    if (!draft.length) {
      Toast.show('请至少选择一个通道')
      return
    }
    if (mode === 'history') {
      const error = validateRange(start, end)
      if (error) {
        Toast.show(error)
        return
      }
      patch({ channels: draft.join(','), start, end })
    } else
      patch({
        channels: draft.join(','),
        period: draftPeriod,
        date: draftDate,
        month: draftMonth,
        overlay: String(draftOverlay),
      })
    setOpen(false)
  }
  const preset = (p: string) => {
    const now = bizNow()
    let a =
      p === '1h'
        ? now.subtract(1, 'hour')
        : p === '7d'
          ? now.subtract(6, 'day').startOf('day')
          : p === '31d'
            ? now.subtract(30, 'day').startOf('day')
            : now.startOf('day')
    if (a.isBefore(earliestDate())) a = earliestDate()
    setStart(a.format('YYYY-MM-DDTHH:mm'))
    setEnd(now.format('YYYY-MM-DDTHH:mm'))
  }
  const openSheet = () => {
    setDraftPeriod(period)
    setDraftDate(date)
    setDraftMonth(month)
    setDraftOverlay(overlay)
    setDraft(valid)
    setHistoryPreset('custom')
    setStart(rangeStart)
    setEnd(rangeEnd)
    setOpen(true)
  }
  const openSheetRef = useRef(openSheet)
  openSheetRef.current = openSheet
  useEffect(() => {
    if (!onFilter) return
    onFilter(
      <button type="button" className="lg-glass lg-press" aria-label="分析条件" onClick={() => openSheetRef.current()}>
        <span style={{ color: 'var(--lg-green)' }}>
          <Icon name="filter" size={20} />
        </span>
        <span>条件</span>
      </button>,
    )
    return () => onFilter(null)
  }, [onFilter])
  return (
    <>
      {onFilter ? null : (
        <button
          type="button"
          className="lg-btn lg-btn-ghost lg-btn-sm"
          style={{ marginBottom: 12 }}
          aria-label="分析条件"
          onClick={openSheet}
        >
          <Icon name="filter" size={16} />
          分析条件
        </button>
      )}
      {mode === 'history' ? (
        <History device={device} channels={valid} start={rangeStart} end={rangeEnd} bindRefresh={bindRefresh} />
      ) : (
        <Comparison device={device} channels={valid} period={period} date={date} month={month} overlay={overlay} />
      )}
      <Sheet
        title="分析条件"
        visible={open}
        close={() => setOpen(false)}
        footer={
          <button type="button" className="lg-btn lg-btn-primary" onClick={apply}>
            应用条件
          </button>
        }
      >
        {mode === 'history' ? (
          <>
            <FilterOptions
              label="时间"
              value={historyPreset}
              options={[
                { label: '1 小时', value: '1h' },
                { label: '今天', value: 'today' },
                { label: '7 天', value: '7d' },
                { label: '31 天', value: '31d' },
                { label: '自定义', value: 'custom' },
              ]}
              onChange={(v) => {
                setHistoryPreset(v)
                if (v !== 'custom') preset(v)
              }}
            />
            {historyPreset === 'custom' && (
              <>
                <div className="lg-field">
                  <label htmlFor="lg-ana-start">开始时间</label>
                  <div className="lg-input-wrap">
                    <input
                      id="lg-ana-start"
                      type="datetime-local"
                      value={start}
                      min={earliestDate().format('YYYY-MM-DDTHH:mm')}
                      max={bizNow().format('YYYY-MM-DDTHH:mm')}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </div>
                </div>
                <div className="lg-field">
                  <label htmlFor="lg-ana-end">结束时间</label>
                  <div className="lg-input-wrap">
                    <input
                      id="lg-ana-end"
                      type="datetime-local"
                      value={end}
                      max={bizNow().format('YYYY-MM-DDTHH:mm')}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <FilterOptions
              label="对比"
              value={draftPeriod}
              options={[
                { label: '日环比', value: 'day' },
                { label: '月环比', value: 'month' },
              ]}
              onChange={(v) => setDraftPeriod(v === 'month' ? 'month' : 'day')}
            />
            {draftPeriod === 'day' ? (
              <div className="lg-field">
                <label htmlFor="lg-ana-date">日期</label>
                <div className="lg-input-wrap">
                  <input
                    id="lg-ana-date"
                    type="date"
                    value={draftDate}
                    max={bizNow().format('YYYY-MM-DD')}
                    onChange={(e) => {
                      if (e.target.value && e.target.value <= bizNow().format('YYYY-MM-DD'))
                        setDraftDate(e.target.value)
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="lg-field">
                <label htmlFor="lg-ana-month">月份</label>
                <div className="lg-input-wrap">
                  <input
                    id="lg-ana-month"
                    type="month"
                    value={draftMonth}
                    max={bizNow().format('YYYY-MM')}
                    onChange={(e) => {
                      if (e.target.value && e.target.value <= bizNow().format('YYYY-MM')) setDraftMonth(e.target.value)
                    }}
                  />
                </div>
              </div>
            )}
            <label className="lg-row" style={{ gap: 8, marginBottom: 14, fontSize: 14, fontWeight: 650 }}>
              <input
                type="checkbox"
                checked={draftOverlay}
                onChange={(e) => setDraftOverlay(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: 'var(--lg-green)' }}
              />
              <span>叠加{draftPeriod === 'day' ? '前一天' : '上月'}</span>
            </label>
          </>
        )}
        <FilterOptions
          label="传感器"
          values={draft.map(String)}
          options={sensors.map((sensor) => ({
            label: `${channelName(sensor)} · ${sensor.channel}`,
            value: String(sensor.channel),
          }))}
          onChange={(value) => {
            const channel = Number(value)
            setDraft((current) =>
              current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel],
            )
          }}
        />
      </Sheet>
    </>
  )
}
function History({
  device,
  channels,
  start,
  end,
  bindRefresh,
}: {
  device: AppDevice
  channels: number[]
  start: string
  end: string
  bindRefresh?: (run: (() => Promise<void>) | null) => void
}) {
  const cid = useCompanyId(),
    [phase, setPhase] = useState<Phase>('loading'),
    [message, setMessage] = useState(''),
    [count, setCount] = useState(0),
    [overview, setOverview] = useState<Series>(new Map()),
    [reloadKey, setReloadKey] = useState(0)
  const ctrl = useRef<AbortController | null>(null)
  const range = useMemo(
    () => [parseBizTime(start).valueOf(), parseBizTime(end).valueOf()] as [number, number],
    [start, end],
  )
  const load = useCallback(
    async (quiet: boolean) => {
      ctrl.current?.abort()
      const controller = new AbortController()
      ctrl.current = controller
      if (!quiet) {
        setPhase('loading')
        setOverview(new Map())
        setCount(0)
      }
      const invalid = validateRange(start, end)
      if (invalid) {
        setPhase('error')
        setMessage(invalid)
        return
      }
      try {
        const sample = await downloadHistory({
          companyId: cid,
          deviceSn: device.deviceSn,
          start: dayjs.tz(start, BIZ_TZ).format(),
          end: dayjs.tz(end, BIZ_TZ).format(),
          points: HISTORY_POINTS,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setOverview(toSeries(sample))
        setCount(sample.frames)
        setReloadKey((k) => k + 1)
        setPhase('ready')
      } catch (e) {
        if (controller.signal.aborted) return
        setMessage(errorText(e))
        setPhase('error')
      }
    },
    [cid, device.deviceSn, start, end],
  )
  useEffect(() => {
    void load(false)
    return () => ctrl.current?.abort()
  }, [load])
  useEffect(() => {
    bindRefresh?.(() => load(true))
    return () => bindRefresh?.(null)
  }, [bindRefresh, load])
  const selected = byChannel(device.sensors).filter((s) => channels.includes(s.channel))
  return (
    <>
      {phase === 'loading' ? (
        <Loading />
      ) : phase === 'error' ? (
        <Failure error={new Error(message)} retry={() => void load(false)} />
      ) : !count ? (
        <Empty title="当前时间范围暂无历史数据" />
      ) : (
        <>
          <div className="h5-notice">{count.toLocaleString()} 条原始记录 · 缺失不补零</div>
          {selected.map((sensor) => (
            <HistorySensorCard
              key={`${sensor.channel}-${reloadKey}`}
              cid={cid}
              deviceSn={device.deviceSn}
              sensor={sensor}
              all={device.sensors}
              overviewPoints={overview.get(sensor.channel) ?? EMPTY_POINTS}
              range={range}
            />
          ))}
        </>
      )}
    </>
  )
}
function HistorySensorCard({
  cid,
  deviceSn,
  sensor,
  all,
  overviewPoints,
  range,
}: {
  cid: number
  deviceSn: string
  sensor: AppDevice['sensors'][number]
  all: AppDevice['sensors']
  overviewPoints: [number, number][]
  range: [number, number]
}) {
  const [zoom, setZoom] = useState<[number, number] | null>(null)
  const [points, setPoints] = useState<[number, number][]>(overviewPoints)
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    if (!zoom) {
      setPoints(overviewPoints)
      setDetailError('')
      return
    }
    const request = new AbortController()
    let stale = false
    setDetailError('')
    void downloadHistory({
      companyId: cid,
      deviceSn,
      start: dayjs(zoom[0]).tz(BIZ_TZ).format(),
      end: dayjs(zoom[1]).tz(BIZ_TZ).format(),
      points: HISTORY_POINTS,
      signal: request.signal,
    })
      .then((sample) => {
        if (stale) return
        const detail = toSeries(sample).get(sensor.channel) ?? []
        setPoints(mergeWindow(overviewPoints, detail, zoom[0], zoom[1]))
      })
      .catch((e) => {
        if (stale || request.signal.aborted) return
        setDetailError(errorText(e))
      })
    return () => {
      stale = true
      request.abort()
    }
  }, [zoom, cid, deviceSn, sensor.channel, overviewPoints])

  return (
    <Card
      title={`${channelName(sensor)} · 通道 ${sensor.channel}${sensor.unit ? `（${sensor.unit}）` : ''}`}
      extra={
        zoom ? (
          <button type="button" className="lg-sec-link" onClick={() => setZoom(null)}>
            重置范围
          </button>
        ) : undefined
      }
    >
      <HistoryChart
        sensor={sensor}
        all={all}
        unit={sensor.unit}
        points={points}
        range={range}
        zoom={zoom}
        onZoom={setZoom}
      />
      {detailError && <p className="h5-warning">{detailError}</p>}
    </Card>
  )
}
function HistoryChart({
  sensor,
  all,
  unit,
  points,
  range,
  zoom,
  onZoom,
}: {
  sensor: AppDevice['sensors'][number]
  all: AppDevice['sensors']
  unit: string
  points: [number, number][]
  range: [number, number]
  zoom: [number, number] | null
  onZoom: (z: [number, number] | null) => void
}) {
  const onZoomRef = useRef(onZoom),
    rangeRef = useRef(range),
    zoomTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  onZoomRef.current = onZoom
  rangeRef.current = range
  useEffect(() => {
    if (!zoom) clearTimeout(zoomTimerRef.current)
  }, [zoom])
  const option = useMemo<ECOption>(
    () => ({
      animation: false,
      color: [channelColor(all, sensor.channel)],
      grid: { left: 8, right: 12, top: 12, bottom: 46, containLabel: true },
      legend: { show: false },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        valueFormatter: (v) => (typeof v === 'number' ? `${v.toFixed(2)} ${unit}` : '—'),
      },
      xAxis: {
        type: 'time',
        min: range[0],
        max: range[1],
        axisLabel: {
          hideOverlap: true,
          fontSize: 11,
          formatter: (v: number) => dayjs(v).tz(BIZ_TZ).format('MM-DD HH:mm'),
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { color: '#eef2f6' } },
      },
      dataZoom: [
        {
          type: 'inside',
          filterMode: 'none',
          startValue: zoom?.[0],
          endValue: zoom?.[1],
          preventDefaultMouseMove: false,
        },
        { type: 'slider', filterMode: 'none', height: 20, bottom: 5, startValue: zoom?.[0], endValue: zoom?.[1] },
      ],
      series: [
        {
          type: 'line',
          name: channelName(sensor),
          showSymbol: false,
          connectNulls: false,
          data: points,
        },
      ],
    }),
    [sensor, all, unit, points, range, zoom],
  )
  const { ref } = useECharts(option, (chart: ECharts) => {
    chart.on('datazoom', () => {
      clearTimeout(zoomTimerRef.current)
      zoomTimerRef.current = setTimeout(() => {
        const dz = (chart.getOption().dataZoom as { start?: number; end?: number }[])?.[0],
          a = rangeRef.current[0],
          b = rangeRef.current[1],
          start = dz?.start ?? 0,
          end = dz?.end ?? 100
        onZoomRef.current(
          start <= 0.01 && end >= 99.99 ? null : [a + ((b - a) * start) / 100, a + ((b - a) * end) / 100],
        )
      }, 250)
    })
    return () => {
      clearTimeout(zoomTimerRef.current)
    }
  })
  return (
    <div
      ref={ref}
      style={{ width: '100%', height: 220 }}
      role="img"
      aria-label={`${channelName(sensor)}历史曲线，单位${unit || '无'}，可缩放与点击读数`}
    />
  )
}
function Comparison({
  device,
  channels,
  period,
  date,
  month,
  overlay,
}: {
  device: AppDevice
  channels: number[]
  period: 'day' | 'month'
  date: string
  month: string
  overlay: boolean
}) {
  const cid = useCompanyId(),
    prevDate = dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'),
    prevMonth = dayjs(`${month}-01`).subtract(1, 'month').format('YYYY-MM')
  const currentDay = useQuery({ ...dailyComparisonQuery(cid, device.deviceSn, date), enabled: period === 'day' }),
    previousDay = useQuery({
      ...dailyComparisonQuery(cid, device.deviceSn, prevDate),
      enabled: period === 'day' && overlay,
    }),
    currentMonth = useQuery({ ...monthlyComparisonQuery(cid, device.deviceSn, month), enabled: period === 'month' }),
    previousMonth = useQuery({
      ...monthlyComparisonQuery(cid, device.deviceSn, prevMonth),
      enabled: period === 'month' && overlay,
    })
  const current = period === 'day' ? currentDay : currentMonth,
    previous = period === 'day' ? previousDay : previousMonth
  const categories =
    period === 'day'
      ? Array.from({ length: 24 }, (_, i) => `${i}时`)
      : Array.from(
          {
            length: Math.max(dayjs(`${month}-01`).daysInMonth(), overlay ? dayjs(`${prevMonth}-01`).daysInMonth() : 0),
          },
          (_, i) => `${i + 1}日`,
        )
  const pending = current.isPending
  return (
    <>
      {!pending && !current.isError && (
        <p className="h5-notice">
          {period === 'day' ? '每小时收到的第一帧快照' : '每天 12:00 起收到的第一帧快照'}
          ，不是平均值。缺失与月份多出的日号均不补零。
        </p>
      )}
      {current.isError ? (
        <Failure
          error={current.error}
          retry={() => {
            void current.refetch()
          }}
        />
      ) : pending ? (
        <Loading />
      ) : !current.data?.records?.length ? (
        <Empty title="当前周期暂无快照数据" />
      ) : (
        byChannel(device.sensors)
          .filter((s) => channels.includes(s.channel))
          .map((s) => {
            const cur =
                period === 'day'
                  ? hourlySeries(currentDay.data?.records, s.channel)
                  : dailySeries(currentMonth.data?.records, s.channel, month),
              prev = overlay
                ? period === 'day'
                  ? hourlySeries(previousDay.data?.records, s.channel)
                  : dailySeries(previousMonth.data?.records, s.channel, prevMonth)
                : null
            return (
              <Card key={s.channel} title={`${channelName(s)} · 通道 ${s.channel}${s.unit ? `（${s.unit}）` : ''}`}>
                <CompareChart
                  categories={categories}
                  current={cur}
                  previous={prev}
                  labels={[period === 'day' ? date : month, period === 'day' ? prevDate : prevMonth]}
                  unit={s.unit}
                />
              </Card>
            )
          })
      )}
      {overlay && previous.isError && (
        <Failure
          error={previous.error}
          retry={() => {
            void previous.refetch()
          }}
        />
      )}
    </>
  )
}
function CompareChart({
  categories,
  current,
  previous,
  labels,
  unit,
}: {
  categories: string[]
  current: (number | null)[]
  previous: (number | null)[] | null
  labels: string[]
  unit: string
}) {
  const option = useMemo<ECOption>(
    () => ({
      animation: false,
      color: ['#0f766e', '#92a3b7'],
      grid: { left: 8, right: 12, top: 44, bottom: 10, containLabel: true },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        valueFormatter: (v) => (typeof v === 'number' ? `${v.toFixed(2)} ${unit}` : '缺失'),
      },
      xAxis: { type: 'category', data: categories, axisLabel: { hideOverlap: true, fontSize: 11 } },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { color: '#eef2f6' } },
      },
      series: [
        {
          type: 'line',
          name: labels[0],
          connectNulls: false,
          data: Array.from({ length: categories.length }, (_, i) => current[i] ?? null),
        },
        ...(previous
          ? [
              {
                type: 'line' as const,
                name: labels[1],
                connectNulls: false,
                lineStyle: { type: 'dashed' as const },
                data: Array.from({ length: categories.length }, (_, i) => previous[i] ?? null),
              },
            ]
          : []),
      ],
    }),
    [categories, current, previous, labels, unit],
  )
  const { ref } = useECharts(option)
  return (
    <div
      ref={ref}
      style={{ width: '100%', height: 220 }}
      role="img"
      aria-label={`当前周期和上一周期对比，单位${unit}`}
    />
  )
}

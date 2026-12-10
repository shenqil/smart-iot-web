import {
  type AlarmQuery,
  type AlarmView,
  alarmDetailQuery,
  fetchAlarmPage,
  nextAlarmCursor,
  processAlarms,
} from '@shared/api/alarm'
import { appSitesQuery } from '@shared/api/site'
import { queryClient } from '@shared/queryClient'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Checkbox, TextArea } from 'antd-mobile'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { BIZ_TZ, bizNow, dayjs, fmtDateTime } from '@/lib/time'
import { TimeFilter } from '../components/TimeRangeFilter'
import { positiveId } from '../filters'
import { useUrlFilters } from '../hooks/useUrlFilters'
import {
  Card,
  DetailList,
  Failure,
  FilterOptions,
  Loading,
  MobileListView,
  Page,
  SearchFilterBar,
  Sheet,
  StatusTag,
  showFailure,
  mobileToast as Toast,
} from '../ui'

export const LEVELS: Record<number, string> = { 1: '紧急', 2: '重要', 3: '警告', 4: '提示' }
const TYPES: Record<string, string> = {
  threshold: '越限',
  online: '上线',
  offline: '离线',
  fault: '故障',
  relay_failed: '定时开关失败',
}
function fmtAlarmTime(v: string | null | undefined) {
  if (!v) return '—'
  const t = dayjs(v).tz(BIZ_TZ)
  const now = bizNow()
  if (t.isSame(now, 'day')) return t.format('HH:mm')
  if (t.isSame(now.subtract(1, 'day'), 'day')) return `昨天 ${t.format('HH:mm')}`
  if (t.year() === now.year()) return t.format('MM-DD HH:mm')
  return t.format('YYYY-MM-DD HH:mm')
}

type ProcessedTab = 'false' | 'true' | 'all'

function parseProcessedTab(raw: string | null): ProcessedTab {
  return raw === 'true' || raw === 'all' ? raw : 'false'
}

function alarmListFilters(params: URLSearchParams, processed: ProcessedTab): Omit<AlarmQuery, 'cursor'> {
  const level = Number(params.get('level'))
  const type = params.get('type')
  const siteId = positiveId(params.get('siteId'))
  const deviceId = positiveId(params.get('deviceId'))
  const keyword = params.get('keyword')?.trim() ?? ''
  const start = params.get('start') || undefined
  const end = params.get('end') || undefined
  return {
    ...(siteId ? { siteId } : {}),
    ...(deviceId ? { deviceId } : {}),
    ...(level >= 1 && level <= 4 ? { level } : {}),
    ...(type && type in TYPES ? { type: type as AlarmQuery['type'] } : {}),
    ...(processed === 'all' ? {} : { processed }),
    ...(keyword ? { keyword } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    pageSize: 20,
  }
}

export default function AlarmsPage() {
  const { alarmId } = useParams()
  return alarmId ? <AlarmDetail id={Number(alarmId)} /> : <AlarmList />
}
function AlarmRow({
  alarm,
  to,
  multi,
  checked,
  showStatus,
  onCheck,
  onProcess,
}: {
  alarm: AlarmView
  to: string
  multi: boolean
  checked: boolean
  showStatus: boolean
  onCheck: (checked: boolean) => void
  onProcess: () => void
}) {
  const title = alarm.description || '设备告警'
  const when = alarm.lastAlarmAt || alarm.createdAt
  const meta = [
    alarm.deviceName,
    `SN ${alarm.deviceSn}`,
    TYPES[alarm.type] ?? alarm.type,
    alarm.alarmCount > 1 ? `${alarm.alarmCount}次` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const body = (
    <>
      <span className="h5-alarm-mark" aria-hidden />
      <span className="h5-alarm-main">
        <strong>{title}</strong>
        <small>
          <span className="h5-alarm-level">{LEVELS[alarm.level] ?? `级别${alarm.level}`}</span>
          {meta ? ` · ${meta}` : ''}
        </small>
      </span>
    </>
  )
  return (
    <article className={`h5-alarm-item level-${alarm.level}`}>
      {multi && !alarm.processed && <Checkbox checked={checked} onChange={onCheck} aria-label={`选择${title}`} />}
      {multi && !alarm.processed ? (
        <button type="button" className="h5-alarm-open" onClick={() => onCheck(!checked)}>
          {body}
        </button>
      ) : (
        <Link className="h5-alarm-open" to={to}>
          {body}
        </Link>
      )}
      <div className="h5-alarm-side">
        <time dateTime={when}>{fmtAlarmTime(when)}</time>
        {!alarm.processed && !multi && (
          <Button size="mini" fill="none" onClick={onProcess}>
            处理
          </Button>
        )}
        {alarm.processed && showStatus && <small>已处理</small>}
        {alarm.processed && !showStatus && alarm.processorName && <small>{alarm.processorName}</small>}
      </div>
    </article>
  )
}
function AlarmList() {
  const cid = useCompanyId(),
    qc = useQueryClient(),
    location = useLocation(),
    isTabActive = location.pathname.endsWith('/alarms'),
    { params, patch } = useUrlFilters(),
    urlProcessed = parseProcessedTab(params.get('processed')),
    [processed, setProcessed] = useState<ProcessedTab>(urlProcessed)
  useLayoutEffect(() => {
    setProcessed(isTabActive ? urlProcessed : 'false')
  }, [isTabActive, urlProcessed])
  const sites = useQuery(appSitesQuery(cid)),
    [filter, setFilter] = useState(false),
    [multi, setMulti] = useState(false),
    [selected, setSelected] = useState<number[]>([]),
    [processing, setProcessing] = useState<number[] | null>(null),
    [text, setText] = useState(params.get('keyword') ?? '')
  const keyword = params.get('keyword') ?? ''
  const listKey = new URLSearchParams(params)
  listKey.delete('cursor')
  listKey.delete('page')
  listKey.delete('processed')
  const filterKey = `${processed}|${listKey.toString()}`
  const liveFilters = alarmListFilters(params, processed)
  const filtersRef = useRef(liveFilters)
  if (isTabActive) filtersRef.current = liveFilters
  const filters = isTabActive ? liveFilters : filtersRef.current
  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'alarms', 'mobile-list', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchAlarmPage(cid, { ...filters, ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    getNextPageParam: (last) => nextAlarmCursor(last),
    enabled: isTabActive,
    refetchInterval: isTabActive ? 60_000 : false,
  })
  const records = useMemo(() => {
    const rows = query.data?.pages.flatMap((page) => page.records ?? []) ?? []
    return [...new Map(rows.map((alarm) => [alarm.id, alarm])).values()]
  }, [query.data?.pages])
  useEffect(() => {
    if (!isTabActive) return
    setText(keyword)
  }, [keyword, isTabActive])
  // biome-ignore lint/correctness/useExhaustiveDependencies: selection belongs to the current filter, not loaded pages
  useEffect(() => {
    if (!isTabActive) return
    setSelected([])
    setMulti(false)
  }, [filterKey, isTabActive])
  useEffect(() => {
    if (!isTabActive || text === keyword) return
    const t = setTimeout(() => patch({ keyword: text.trim() }), 500)
    return () => clearTimeout(t)
  }, [text, keyword, patch, isTabActive])
  const base = `/h5/${cid}`
  const scope = filters.deviceId
    ? `设备 #${filters.deviceId}`
    : filters.siteId
      ? (sites.data?.find((s) => s.id === filters.siteId)?.name ?? '当前园区')
      : '全部园区'
  const summary = [
    scope,
    filters.level ? (LEVELS[filters.level] ?? '') : '',
    filters.type ? (TYPES[filters.type] ?? '') : '',
    filters.start || filters.end ? '已选时间' : '',
    '仅保留当月与上月',
  ]
    .filter(Boolean)
    .join(' · ')
  const hasActiveFilter = Boolean(
    filters.siteId || filters.deviceId || filters.level || filters.type || filters.start || filters.end,
  )
  const toggle = (id: number, checked: boolean) =>
    setSelected((v) => (checked ? (v.includes(id) ? v : [...v, id]) : v.filter((item) => item !== id)))
  return (
    <Page
      title="告警"
      back={positiveId(params.get('deviceId')) != null}
      tabs={[
        { key: 'false', title: '未处理' },
        { key: 'true', title: '已处理' },
        { key: 'all', title: '全部' },
      ]}
      tab={processed}
      onTab={(v) => {
        const next = parseProcessedTab(v)
        if (next === processed) return
        qc.removeQueries({ queryKey: ['app', cid, 'alarms', 'mobile-list'] })
        setProcessed(next)
      }}
      tools={
        <div className="h5-chrome-tools">
          <SearchFilterBar
            placeholder="设备 SN、名称或描述"
            value={text}
            onChange={setText}
            onFilter={() => setFilter(true)}
            filterLabel="筛选告警"
            filterActive={hasActiveFilter}
          />
          <div className="h5-row">
            <small className="h5-muted">{summary}</small>
            <Button
              size="small"
              fill="none"
              onClick={() => {
                setSelected([])
                setMulti((v) => !v)
              }}
              disabled={!records.some((a) => !a.processed)}
            >
              {multi ? '退出多选' : '多选处理'}
            </Button>
          </div>
        </div>
      }
    >
      <MobileListView
        items={records}
        keyExtractor={(a) => a.id}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => {
          void query.refetch()
        }}
        onRefresh={async () => {
          setSelected([])
          await query.refetch()
        }}
        hasMore={!!query.hasNextPage}
        loadMore={
          records.length
            ? async () => {
                await query.fetchNextPage()
              }
            : undefined
        }
        emptyTitle="暂无匹配告警"
        renderItem={(a) => (
          <AlarmRow
            alarm={a}
            to={`${base}/alarms/${a.id}`}
            multi={multi}
            checked={selected.includes(a.id)}
            showStatus={processed === 'all'}
            onCheck={(checked) => toggle(a.id, checked)}
            onProcess={() => setProcessing([a.id])}
          />
        )}
      />
      {multi && <div className="h5-batch-spacer" />}
      {multi && (
        <div className="h5-batch-bar">
          <span>已选 {selected.length} 条</span>
          <Button color="primary" disabled={!selected.length} onClick={() => setProcessing(selected)}>
            处理所选
          </Button>
        </div>
      )}
      <Sheet title="告警筛选" visible={filter} close={() => setFilter(false)}>
        <FilterOptions
          label="园区"
          value={filters.siteId ? String(filters.siteId) : ''}
          options={[
            { label: '全部', value: '' },
            ...(sites.data ?? []).map((s) => ({ label: s.name, value: String(s.id) })),
          ]}
          onChange={(v) => patch({ siteId: v, deviceId: '' })}
        />
        {filters.deviceId && (
          <FilterOptions
            label="设备"
            value="current"
            options={[
              { label: '全部', value: '' },
              { label: `当前设备 #${filters.deviceId}`, value: 'current' },
            ]}
            onChange={(v) => {
              if (!v) patch({ deviceId: '' })
            }}
          />
        )}
        <FilterOptions
          label="级别"
          value={filters.level ? String(filters.level) : ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(LEVELS).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ level: v })}
        />
        <FilterOptions
          label="类型"
          value={filters.type ?? ''}
          options={[{ label: '全部', value: '' }, ...Object.entries(TYPES).map(([value, label]) => ({ value, label }))]}
          onChange={(v) => patch({ type: v })}
        />
        <TimeFilter
          start={filters.start}
          end={filters.end}
          preset={params.get('range')}
          apply={(start, end, range) => patch({ start, end, range })}
        />
      </Sheet>
      <ProcessSheet
        ids={processing}
        close={() => setProcessing(null)}
        done={() => {
          setSelected([])
          setMulti(false)
        }}
      />
    </Page>
  )
}
export function ProcessSheet({ ids, close, done }: { ids: number[] | null; close: () => void; done?: () => void }) {
  const cid = useCompanyId(),
    me = useMe(),
    [remark, setRemark] = useState(''),
    [busy, setBusy] = useState(false),
    lock = useRef(false),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: each selected ID set starts a new processing form
  useEffect(() => {
    setRemark('')
  }, [ids])
  const submit = async () => {
    if (!ids?.length || lock.current) return
    lock.current = true
    setBusy(true)
    try {
      const result = await processAlarms(cid, ids, remark.trim())
      if (alive.current) {
        Toast.show({
          content: `实际处理 ${result.affected} 条告警${result.affected < ids.length ? '，其余可能已被他人处理或不再可访问' : ''}`,
        })
        done?.()
        close()
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['app', cid, 'alarms'] }),
        queryClient.invalidateQueries({ queryKey: ['app', cid, 'devices'] }),
      ])
    } catch (e) {
      if (alive.current) showFailure(e)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <Sheet
      title={`处理 ${ids?.length ?? 0} 条告警`}
      visible={!!ids}
      dismissible={!busy}
      footer={
        <Button block color="primary" loading={busy} onClick={submit}>
          确认处理
        </Button>
      }
      close={() => {
        if (!busy) close()
      }}
    >
      <p className="h5-notice">
        只处理所选 ID，不会处理其他记录。人工处理不代表异常已解除；处理状态对同一设备的其他授权企业共享。
      </p>
      <p>处理人：{me.nickname || me.username}</p>
      <TextArea
        placeholder="处理备注（选填）"
        value={remark}
        onChange={setRemark}
        maxLength={2000}
        showCount
        autoSize={{ minRows: 3, maxRows: 6 }}
        disabled={busy}
      />
    </Sheet>
  )
}
function AlarmDetail({ id }: { id: number }) {
  const cid = useCompanyId(),
    query = useQuery(alarmDetailQuery(cid, id)),
    [processing, setProcessing] = useState<number[] | null>(null),
    a = query.data
  return (
    <Page title="告警详情">
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Failure
          error={query.error}
          retry={() => {
            void query.refetch()
          }}
        />
      ) : (
        a && (
          <>
            <Card>
              <div className="h5-tags">
                <span className={`h5-level level-${a.level}`}>{LEVELS[a.level] ?? a.level}</span>
                <StatusTag>{a.processed ? '已处理' : '未处理'}</StatusTag>
              </div>
              <h1>{a.description || '设备告警'}</h1>
              <p>
                {a.deviceName} · SN {a.deviceSn}
              </p>
            </Card>
            <Card title="告警详情">
              <DetailList
                items={[
                  { label: '类型', value: TYPES[a.type] },
                  { label: '触发时间', value: fmtDateTime(a.createdAt) },
                  { label: '触发值', value: a.triggerValue ?? '—' },
                  { label: '通道', value: a.channel ?? '—' },
                ]}
              />
            </Card>
            {a.processed ? (
              <Card title="处理信息">
                <p>
                  {a.processorName} · {fmtDateTime(a.processedAt)}
                </p>
                <p>{a.processRemark || '未填写备注'}</p>
              </Card>
            ) : (
              <Button block color="primary" onClick={() => setProcessing([a.id])}>
                处理此告警
              </Button>
            )}
            <Link className="h5-navigation-card" to={`/h5/${cid}/devices?deviceId=${a.deviceId}`}>
              查看关联设备 ›
            </Link>
          </>
        )
      )}
      <ProcessSheet ids={processing} close={() => setProcessing(null)} />
    </Page>
  )
}

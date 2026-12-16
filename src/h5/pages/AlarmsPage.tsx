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
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { BIZ_TZ, bizNow, dayjs, fmtDateTime } from '@/lib/time'
import { TimeFilter } from '../components/TimeRangeFilter'
import { positiveId } from '../filters'
import { useUrlFilters } from '../hooks/useUrlFilters'
import {
  Card,
  CompactSwitch,
  DetailList,
  Failure,
  FilterOptions,
  Icon,
  Loading,
  MobileListView,
  Page,
  SearchFilterBar,
  Sheet,
  StatusTag,
  showFailure,
  mobileToast as Toast,
} from '../ui'
import { TabActiveContext } from './Layout'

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
  const deviceSn = params.get('deviceSn')?.trim() || undefined
  const keyword = params.get('keyword')?.trim() ?? ''
  const start = params.get('start') || undefined
  const end = params.get('end') || undefined
  return {
    ...(siteId ? { siteId } : {}),
    ...(deviceSn ? { deviceSn } : {}),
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
}: {
  alarm: AlarmView
  to: string
  multi: boolean
  checked: boolean
  showStatus: boolean
  onCheck: (checked: boolean) => void
}) {
  const severe = alarm.level <= 2
  return (
    <div className="lg-list-row" style={{ alignItems: 'flex-start', gap: 10 }}>
      {multi && !alarm.processed && (
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
          aria-label={`选择告警 ${alarm.description || alarm.id}`}
          style={{ width: 20, height: 20, marginTop: 10, accentColor: 'var(--lg-green)', flex: 'none' }}
        />
      )}
      <Link to={to} className="lg-row lg-grow" style={{ alignItems: 'flex-start', gap: 11 }}>
        <span
          className="lg-tile lg-tile-sm"
          style={{
            background: severe ? 'linear-gradient(150deg,#fb7185,#e11d48)' : 'linear-gradient(150deg,#ffb340,#f07f13)',
          }}
        >
          <Icon name="alert" size={18} />
        </span>
        <span className="lg-grow">
          <span className="lg-tag-row" style={{ marginBottom: 4 }}>
            <span className={`lg-tag ${severe ? 'severe' : 'warn'}`}>{LEVELS[alarm.level] ?? '告警'}</span>
            <span className="lg-tag plain">{TYPES[alarm.type] ?? alarm.type}</span>
            {showStatus && (
              <span className={`lg-tag ${alarm.processed ? 'online' : 'plain'}`}>
                {alarm.processed ? '已处理' : '未处理'}
              </span>
            )}
          </span>
          <span className="lg-list-name">{alarm.description || '设备告警'}</span>
          <span className="lg-list-sub">
            {alarm.deviceName || alarm.deviceSn} · {alarm.deviceSn}
          </span>
        </span>
        <span
          className="lg-muted"
          style={{ fontSize: 11.5, whiteSpace: 'nowrap', paddingTop: 2, fontVariantNumeric: 'tabular-nums' }}
        >
          {fmtAlarmTime(alarm.lastAlarmAt)}
        </span>
      </Link>
    </div>
  )
}

const PROCESSED_TABS: readonly { key: ProcessedTab; label: string }[] = [
  { key: 'false', label: '未处理' },
  { key: 'true', label: '已处理' },
  { key: 'all', label: '全部' },
]

function AlarmList() {
  const cid = useCompanyId()
  const location = useLocation()
  const { params, patch } = useUrlFilters()
  const isTabActive = useContext(TabActiveContext)
  const isSubpage = location.pathname.endsWith('/alarm-list') || params.has('deviceSn')

  const [processed, setProcessed] = useState<ProcessedTab>(() => parseProcessedTab(params.get('processed')))
  const urlProcessed = params.get('processed')
  const prevUrlProcessed = useRef(urlProcessed)
  useEffect(() => {
    if (!isTabActive) return
    if (urlProcessed !== prevUrlProcessed.current) {
      prevUrlProcessed.current = urlProcessed
      if (urlProcessed !== null) setProcessed(parseProcessedTab(urlProcessed))
    }
  }, [urlProcessed, isTabActive])

  const [search, setSearch] = useState(params.get('keyword') ?? '')
  const [open, setOpen] = useState(false)
  const [multi, setMulti] = useState(false)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [handling, setHandling] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const selectProcessed = (next: ProcessedTab) => {
    setProcessed(next)
    setMulti(false)
    setPicked(new Set())
    window.scrollTo(0, 0)
  }

  const sites = useQuery(appSitesQuery(cid))
  const keyword = params.get('keyword') ?? ''
  const filters = alarmListFilters(params, processed)

  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'alarms', 'mobile-list', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchAlarmPage(cid, { ...filters, ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    getNextPageParam: (last) => nextAlarmCursor(last),
    enabled: isTabActive,
  })

  useEffect(() => {
    if (!isTabActive) return
    setSearch(keyword)
  }, [keyword, isTabActive])

  useEffect(() => {
    if (!isTabActive || search === keyword) return
    const timer = setTimeout(() => patch({ keyword: search.trim() }), 400)
    return () => clearTimeout(timer)
  }, [search, keyword, patch, isTabActive])

  const records = useMemo(() => {
    const rows = query.data?.pages.flatMap((page) => page.records ?? []) ?? []
    return [...new Map(rows.map((r) => [r.id, r])).values()]
  }, [query.data?.pages])

  const hasFilter = Boolean(
    filters.siteId || filters.deviceSn || filters.level || filters.type || filters.start || filters.end,
  )

  const submitBatch = async () => {
    if (!picked.size || busy) return
    setBusy(true)
    try {
      await processAlarms(cid, [...picked], note.trim())
      Toast.show(`已处理 ${picked.size} 条告警`)
      setPicked(new Set())
      setMulti(false)
      setHandling(false)
      setNote('')
      await queryClient.invalidateQueries({ queryKey: ['app', cid, 'alarms'] })
    } catch (e) {
      showFailure(e)
    } finally {
      setBusy(false)
    }
  }

  const compactSwitch = (
    <CompactSwitch value={processed} options={PROCESSED_TABS} onChange={selectProcessed} ariaLabel="告警状态" />
  )

  return (
    <Page
      header={isSubpage}
      back={isSubpage}
      title="告警"
      search={
        isSubpage
          ? {
              value: search,
              onChange: setSearch,
              placeholder: '搜索设备 SN / 名称、告警描述',
              onFilter: () => setOpen(true),
              filterLabel: '筛选告警',
              filterActive: hasFilter,
              trailing: compactSwitch,
            }
          : undefined
      }
    >
      {!isSubpage && (
        <div className="lg-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', paddingInline: 6 }}>
          <div>
            <h1 className="lg-page-title">告警</h1>
            <p className="lg-page-sub">越限、离线等异常事件集中处理</p>
          </div>
          {processed !== 'true' && (
            <button
              type="button"
              className="lg-chip"
              style={{ marginBottom: 14 }}
              onClick={() => {
                setMulti((v) => !v)
                setPicked(new Set())
              }}
            >
              {multi ? '取消多选' : '批量处理'}
            </button>
          )}
        </div>
      )}

      {isSubpage && processed !== 'true' && (
        <div className="lg-row" style={{ justifyContent: 'flex-end', marginBottom: 10, paddingInline: 4 }}>
          <button
            type="button"
            className="lg-chip"
            onClick={() => {
              setMulti((v) => !v)
              setPicked(new Set())
            }}
          >
            {multi ? '取消多选' : '批量处理'}
          </button>
        </div>
      )}

      {!isSubpage && (
        <SearchFilterBar
          className="lg-alarms-searchbar"
          value={search}
          onChange={setSearch}
          placeholder="搜索设备 SN / 名称、告警描述"
          onFilter={() => setOpen(true)}
          filterLabel="筛选告警"
          filterActive={hasFilter}
          trailing={compactSwitch}
        />
      )}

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
        emptyTitle="暂无符合条件的告警"
        renderItem={(a) => (
          <AlarmRow
            alarm={a}
            to={`/h5/${cid}/alarms/${a.id}`}
            multi={multi}
            checked={picked.has(a.id)}
            showStatus={processed === 'all'}
            onCheck={(v) =>
              setPicked((prev) => {
                const next = new Set(prev)
                if (v) next.add(a.id)
                else next.delete(a.id)
                return next
              })
            }
          />
        )}
      />

      {multi && picked.size > 0 && (
        <div className="lg-batch-bar lg-glass-strong">
          <span style={{ fontWeight: 700, fontSize: 14 }}>已选 {picked.size} 条</span>
          <button type="button" className="lg-btn lg-btn-primary lg-btn-sm" onClick={() => setHandling(true)}>
            处理选中
          </button>
        </div>
      )}

      <Sheet
        title="筛选告警"
        visible={open}
        close={() => setOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="lg-btn lg-btn-ghost"
              style={{ flex: '0 0 108px' }}
              onClick={() => {
                patch({ siteId: '', deviceSn: '', level: '', type: '', start: '', end: '', range: '' })
                setOpen(false)
              }}
            >
              重置
            </button>
            <button type="button" className="lg-btn lg-btn-primary" onClick={() => setOpen(false)}>
              确定
            </button>
          </>
        }
      >
        <FilterOptions
          label="告警级别"
          value={filters.level ? String(filters.level) : ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(LEVELS).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ level: v })}
        />
        <FilterOptions
          label="告警类型"
          value={filters.type ?? ''}
          options={[{ label: '全部', value: '' }, ...Object.entries(TYPES).map(([value, label]) => ({ value, label }))]}
          onChange={(v) => patch({ type: v })}
        />
        <FilterOptions
          label="园区"
          value={filters.siteId ? String(filters.siteId) : ''}
          options={[
            { label: '全部', value: '' },
            ...(sites.data ?? []).map((s) => ({ label: s.name, value: String(s.id) })),
          ]}
          onChange={(v) => patch({ siteId: v, deviceSn: '' })}
        />
        {filters.deviceSn && (
          <FilterOptions
            label="设备"
            value="current"
            options={[
              { label: '全部', value: '' },
              { label: `当前设备 ${filters.deviceSn}`, value: 'current' },
            ]}
            onChange={(v) => {
              if (!v) patch({ deviceSn: '' })
            }}
          />
        )}
        <TimeFilter
          start={filters.start}
          end={filters.end}
          preset={params.get('range')}
          apply={(start, end, range) => patch({ start, end, range })}
        />
      </Sheet>

      <Sheet
        title={`批量处理 (${picked.size} 条)`}
        visible={handling}
        close={() => setHandling(false)}
        footer={
          <button type="button" className="lg-btn lg-btn-primary" disabled={busy} onClick={() => void submitBatch()}>
            {busy ? '处理中…' : '确认处理'}
          </button>
        }
      >
        <div className="lg-field">
          <label htmlFor="lg-batch-note">处理备注（选填）</label>
          <div className="lg-input-wrap">
            <textarea
              id="lg-batch-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：现场巡检已恢复"
              maxLength={500}
            />
          </div>
        </div>
      </Sheet>
    </Page>
  )
}

function AlarmDetail({ id }: { id: number }) {
  const cid = useCompanyId()
  const me = useMe()
  const qc = useQueryClient()
  const q = useQuery(alarmDetailQuery(cid, id))
  const a = q.data
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const handle = async () => {
    if (!a || busy) return
    setBusy(true)
    try {
      await processAlarms(cid, [a.id], note.trim())
      Toast.show('告警已处理')
      setOpen(false)
      setNote('')
      await qc.invalidateQueries({ queryKey: ['app', cid, 'alarms'] })
    } catch (e) {
      showFailure(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title="告警详情">
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <Failure error={q.error} retry={() => void q.refetch()} />
      ) : (
        a && (
          <>
            <Card>
              <div className="lg-tag-row" style={{ marginBottom: 10 }}>
                <StatusTag tone={a.level <= 2 ? 'danger' : 'warning'}>{LEVELS[a.level] ?? '告警'}</StatusTag>
                <StatusTag tone={a.processed ? 'success' : 'plain'}>{a.processed ? '已处理' : '未处理'}</StatusTag>
                <StatusTag tone="plain">{TYPES[a.type] ?? a.type}</StatusTag>
              </div>
              <div style={{ fontSize: 21, fontWeight: 850, lineHeight: 1.35, color: 'var(--lg-ink)' }}>
                {a.description || '设备告警'}
              </div>
              <div className="lg-list-sub" style={{ marginTop: 6 }}>
                {a.deviceName || a.deviceSn} · {a.deviceSn}
              </div>
            </Card>

            <Card>
              <DetailList
                items={[
                  { label: '告警类型', value: TYPES[a.type] ?? a.type },
                  { label: '首次触发', value: fmtDateTime(a.createdAt) },
                  { label: '最近触发', value: fmtDateTime(a.lastAlarmAt) },
                  { label: '触发次数', value: `${a.alarmCount} 次` },
                  { label: '通道', value: a.channel != null ? `通道 ${a.channel}` : '—' },
                  { label: '触发值', value: a.triggerValue != null ? String(a.triggerValue) : '—' },
                  ...(a.processed
                    ? [
                        { label: '处理人', value: a.processorName || me.nickname || '—' },
                        { label: '处理时间', value: fmtDateTime(a.processedAt) },
                        { label: '处理备注', value: a.processRemark || '—' },
                      ]
                    : []),
                ]}
              />
            </Card>

            {a.processed ? (
              <div className="lg-notice lg-notice-success">该告警已完成处理</div>
            ) : (
              <button type="button" className="lg-btn lg-btn-primary" onClick={() => setOpen(true)}>
                处理此告警
              </button>
            )}

            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <Link
                className="lg-sec-link"
                style={{ color: '#fff', fontSize: 14 }}
                to={`/h5/${cid}/devices?deviceSn=${encodeURIComponent(a.deviceSn)}`}
              >
                查看关联设备
                <Icon name="chevR" size={16} />
              </Link>
            </div>

            <Sheet
              title="处理告警"
              visible={open}
              close={() => setOpen(false)}
              footer={
                <button type="button" className="lg-btn lg-btn-primary" disabled={busy} onClick={() => void handle()}>
                  {busy ? '处理中…' : '确认处理'}
                </button>
              }
            >
              <div className="lg-field">
                <label htmlFor="lg-alarm-note">处理备注（选填）</label>
                <div className="lg-input-wrap">
                  <textarea
                    id="lg-alarm-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="填写处理过程或原因"
                    maxLength={500}
                  />
                </div>
              </div>
            </Sheet>
          </>
        )
      )}
    </Page>
  )
}

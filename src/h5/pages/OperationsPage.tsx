import { type OperationQuery, operationsQuery } from '@shared/api/relay'
import { appSitesQuery } from '@shared/api/site'
import { opDisplayStatus } from '@shared/telemetry/lib/realtime'
import { useQuery } from '@tanstack/react-query'
import { Button, SearchBar } from 'antd-mobile'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { fmtDateTime } from '@/lib/time'
import { TimeFilter } from '../components/TimeRangeFilter'
import { positiveId } from '../filters'
import { useUrlFilters } from '../hooks/useUrlFilters'
import { Card, FilterOptions, Icon, MobileListView, Notice, Page, Pagination, Sheet, StatusTag } from '../ui'

const SOURCES: Record<string, string> = {
  manual: '手动',
  linkage: '联动',
  schedule: '定时',
  hold: '接管',
  release: '恢复自动',
}
const STATUS: Record<string, string> = { pending: '执行中', success: '成功', failed: '失败', timeout: '未应答' }
export default function OperationsPage() {
  const cid = useCompanyId(),
    { params, patch, goCursor } = useUrlFilters(),
    [open, setOpen] = useState(false),
    [search, setSearch] = useState(params.get('keyword') ?? ''),
    sites = useQuery(appSitesQuery(cid)),
    cursor = params.get('cursor') || undefined
  const source = params.get('source'),
    status = params.get('status'),
    keyword = params.get('keyword') ?? ''
  const listKey = new URLSearchParams(params)
  listKey.delete('cursor')
  listKey.delete('page')
  const filterKey = listKey.toString()
  const [history, setHistory] = useState<{ key: string; prev: string[] }>({ key: filterKey, prev: [] })
  if (history.key !== filterKey) setHistory({ key: filterKey, prev: [] })
  const q: OperationQuery = {
    cursor,
    pageSize: 20,
    siteId: positiveId(params.get('siteId')),
    deviceId: positiveId(params.get('deviceId')),
    source: source && source in SOURCES ? (source as OperationQuery['source']) : undefined,
    status: status && status in STATUS ? (status as OperationQuery['status']) : undefined,
    keyword: keyword || undefined,
    start: params.get('start') || undefined,
    end: params.get('end') || undefined,
  }
  const query = useQuery(operationsQuery(cid, q)),
    now = useNow(10_000)
  useEffect(() => {
    setSearch(keyword)
  }, [keyword])
  useEffect(() => {
    if (keyword === search) return
    const t = setTimeout(() => patch({ keyword: search.trim() }), 500)
    return () => clearTimeout(t)
  }, [keyword, search, patch])
  return (
    <Page
      title="操作记录"
      right={
        <Button fill="none" onClick={() => setOpen(true)} aria-label="筛选记录">
          <Icon name="filter" />
        </Button>
      }
      tools={
        <div className="h5-chrome-tools">
          <SearchBar placeholder="设备 SN、操作人" value={search} onChange={setSearch} />
        </div>
      }
    >
      <Notice>同一设备的操作记录在授权范围内共享 · 保留当月与上月</Notice>
      <MobileListView
        items={query.data?.records ?? []}
        keyExtractor={(r) => r.id}
        isPending={query.isPending || query.isPlaceholderData}
        isError={query.isError}
        error={query.error}
        onRetry={() => {
          void query.refetch()
        }}
        onRefresh={async () => {
          await query.refetch()
        }}
        emptyTitle="暂无操作记录"
        renderItem={(r) => (
          <Card key={r.id} className="h5-record-card">
            <div className="h5-tags">
              <span className="h5-chip">{SOURCES[r.source] ?? r.source}</span>
              <StatusTag
                tone={
                  opDisplayStatus(r, now) === 'success'
                    ? 'success'
                    : opDisplayStatus(r, now) === 'failed'
                      ? 'danger'
                      : 'warning'
                }
              >
                {STATUS[opDisplayStatus(r, now)] ?? r.status}
              </StatusTag>
            </div>
            <h2>
              {r.source === 'hold'
                ? '进入手动接管'
                : r.source === 'release'
                  ? '恢复自动'
                  : r.targetState === 1
                    ? '开启'
                    : '关闭'}{' '}
              · 通道 {r.channel}
            </h2>
            <p>
              {r.operatorName || '自动任务'} · {fmtDateTime(r.createdAt)}
            </p>
            <p className="h5-muted">SN {r.deviceSn}</p>
            {r.source === 'hold' || r.source === 'release' ? (
              <p className="h5-muted">此记录为控制模式变更，不表示下发了开关命令。</p>
            ) : (
              <p>设备回报：{r.actualState == null ? '尚未确认' : r.actualState ? '开启' : '关闭'}</p>
            )}
            {r.errorMessage && <p className="h5-warning">{r.errorMessage}</p>}
            <Link to={`/h5/${cid}/devices?deviceId=${r.deviceId}`}>关联设备 ›</Link>
          </Card>
        )}
        footer={
          <Pagination
            page={history.prev.length + 1}
            hasMore={!!query.data?.hasMore && !!query.data?.nextCursor && !query.isError && !query.isPlaceholderData}
            canPrev={history.prev.length > 0 || !!cursor}
            busy={query.isFetching}
            onPrev={() => {
              const prev = history.prev.at(-1)
              setHistory((h) => ({ ...h, prev: h.prev.slice(0, -1) }))
              goCursor(prev || undefined)
            }}
            onNext={() => {
              const next = query.data?.nextCursor
              if (!next || query.isPlaceholderData) return
              setHistory((h) => ({ ...h, prev: [...h.prev, cursor ?? ''] }))
              goCursor(next)
            }}
          />
        }
      />
      <Sheet title="记录筛选" visible={open} close={() => setOpen(false)}>
        <FilterOptions
          label="园区"
          value={q.siteId ? String(q.siteId) : ''}
          options={[
            { label: '全部', value: '' },
            ...(sites.data ?? []).map((s) => ({ label: s.name, value: String(s.id) })),
          ]}
          onChange={(v) => patch({ siteId: v, deviceId: '' })}
        />
        {q.deviceId && (
          <FilterOptions
            label="设备"
            value="current"
            options={[
              { label: '全部', value: '' },
              { label: `当前设备 #${q.deviceId}`, value: 'current' },
            ]}
            onChange={(v) => {
              if (!v) patch({ deviceId: '' })
            }}
          />
        )}
        <FilterOptions
          label="来源"
          value={q.source ?? ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(SOURCES).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ source: v })}
        />
        <FilterOptions
          label="结果"
          value={q.status ?? ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(STATUS).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ status: v })}
        />
        <TimeFilter
          start={q.start}
          end={q.end}
          preset={params.get('range')}
          apply={(start, end, range) => patch({ start, end, range })}
        />
      </Sheet>
    </Page>
  )
}

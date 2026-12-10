import { fetchOperationsPage, nextOperationCursor, type OperationQuery } from '@shared/api/relay'
import { appSitesQuery } from '@shared/api/site'
import { opDisplayStatus } from '@shared/telemetry/lib/realtime'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { fmtDateTime } from '@/lib/time'
import { TimeFilter } from '../components/TimeRangeFilter'
import { positiveId } from '../filters'
import { useUrlFilters } from '../hooks/useUrlFilters'
import { Card, FilterOptions, MobileListView, Notice, Page, SearchFilterBar, Sheet, StatusTag } from '../ui'

const SOURCES: Record<string, string> = {
  manual: '手动',
  linkage: '联动',
  schedule: '定时',
  hold: '接管',
  release: '恢复自动',
}
const STATUS: Record<string, string> = { pending: '执行中', success: '成功', failed: '失败', timeout: '未应答' }

function operationFilters(params: URLSearchParams): Omit<OperationQuery, 'cursor'> {
  const source = params.get('source')
  const status = params.get('status')
  const siteId = positiveId(params.get('siteId'))
  const deviceId = positiveId(params.get('deviceId'))
  const keyword = params.get('keyword')?.trim() ?? ''
  const start = params.get('start') || undefined
  const end = params.get('end') || undefined
  return {
    pageSize: 20,
    ...(siteId ? { siteId } : {}),
    ...(deviceId ? { deviceId } : {}),
    ...(source && source in SOURCES ? { source: source as OperationQuery['source'] } : {}),
    ...(status && status in STATUS ? { status: status as OperationQuery['status'] } : {}),
    ...(keyword ? { keyword } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  }
}

export default function OperationsPage() {
  const cid = useCompanyId(),
    { params, patch } = useUrlFilters(),
    [open, setOpen] = useState(false),
    [search, setSearch] = useState(params.get('keyword') ?? ''),
    sites = useQuery(appSitesQuery(cid))
  const keyword = params.get('keyword') ?? ''
  const filters = operationFilters(params)
  const query = useInfiniteQuery({
    queryKey: ['app', cid, 'operations', 'mobile-list', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchOperationsPage(cid, { ...filters, ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    getNextPageParam: (last) => nextOperationCursor(last),
  })
  const records = useMemo(() => {
    const rows = query.data?.pages.flatMap((page) => page.records ?? []) ?? []
    return [...new Map(rows.map((record) => [record.id, record])).values()]
  }, [query.data?.pages])
  const now = useNow(10_000)
  useEffect(() => {
    setSearch(keyword)
  }, [keyword])
  useEffect(() => {
    if (keyword === search) return
    const t = setTimeout(() => patch({ keyword: search.trim() }), 500)
    return () => clearTimeout(t)
  }, [keyword, search, patch])
  const hasActiveFilter = Boolean(
    filters.siteId || filters.deviceId || filters.source || filters.status || filters.start || filters.end,
  )
  return (
    <Page
      title="操作记录"
      tools={
        <div className="h5-chrome-tools">
          <SearchFilterBar
            placeholder="设备 SN、操作人"
            value={search}
            onChange={setSearch}
            onFilter={() => setOpen(true)}
            filterLabel="筛选记录"
            filterActive={hasActiveFilter}
          />
        </div>
      }
    >
      <Notice>同一设备的操作记录在授权范围内共享 · 保留当月与上月</Notice>
      <MobileListView
        items={records}
        keyExtractor={(r) => r.id}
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
      />
      <Sheet title="记录筛选" visible={open} close={() => setOpen(false)}>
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
          label="来源"
          value={filters.source ?? ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(SOURCES).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ source: v })}
        />
        <FilterOptions
          label="结果"
          value={filters.status ?? ''}
          options={[
            { label: '全部', value: '' },
            ...Object.entries(STATUS).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => patch({ status: v })}
        />
        <TimeFilter
          start={filters.start}
          end={filters.end}
          preset={params.get('range')}
          apply={(start, end, range) => patch({ start, end, range })}
        />
      </Sheet>
    </Page>
  )
}

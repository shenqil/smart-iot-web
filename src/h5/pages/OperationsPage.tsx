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
import { FilterOptions, Icon, MobileListView, Notice, Page, SearchFilterBar, Sheet, StatusTag } from '../ui'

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
  const deviceSn = params.get('deviceSn')?.trim() || undefined
  const keyword = params.get('keyword')?.trim() ?? ''
  const start = params.get('start') || undefined
  const end = params.get('end') || undefined
  return {
    pageSize: 20,
    ...(siteId ? { siteId } : {}),
    ...(deviceSn ? { deviceSn } : {}),
    ...(source && source in SOURCES ? { source: source as OperationQuery['source'] } : {}),
    ...(status && status in STATUS ? { status: status as OperationQuery['status'] } : {}),
    ...(keyword ? { keyword } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  }
}

export default function OperationsPage() {
  const cid = useCompanyId()
  const { params, patch } = useUrlFilters()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState(params.get('keyword') ?? '')
  const sites = useQuery(appSitesQuery(cid))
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
    const t = setTimeout(() => patch({ keyword: search.trim() }), 400)
    return () => clearTimeout(t)
  }, [keyword, search, patch])

  const hasActiveFilter = Boolean(
    filters.siteId || filters.deviceSn || filters.source || filters.status || filters.start || filters.end,
  )

  return (
    <Page title="操作记录">
      <SearchFilterBar
        placeholder="搜索设备 SN、名称、操作人"
        value={search}
        onChange={setSearch}
        onFilter={() => setOpen(true)}
        filterLabel="筛选记录"
        filterActive={hasActiveFilter}
      />

      <Notice>同一设备的操作记录在授权范围内共享 · 保留当月与上月</Notice>

      <MobileListView
        items={records}
        keyExtractor={(r) => r.id}
        cardWrap={false}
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
        renderItem={(r) => {
          const st = opDisplayStatus(r, now)
          const title =
            r.source === 'hold'
              ? '进入手动接管'
              : r.source === 'release'
                ? '恢复自动控制'
                : r.targetState === 1
                  ? '开启继电器'
                  : '关闭继电器'
          return (
            <div className="lg-card" style={{ padding: '14px 16px', marginBottom: 10 }}>
              <div className="lg-timeline">
                <div
                  className={`lg-tl-item${st === 'failed' || st === 'timeout' ? ' is-fail' : st === 'pending' ? ' is-pending' : ''}`}
                  style={{ padding: 0 }}
                >
                  <div className="lg-row" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div className="lg-grow">
                      <div className="lg-tag-row" style={{ marginBottom: 6 }}>
                        <StatusTag tone="plain">{SOURCES[r.source] ?? r.source}</StatusTag>
                        <StatusTag tone={st === 'success' ? 'success' : st === 'failed' ? 'danger' : 'warning'}>
                          {STATUS[st] ?? r.status}
                        </StatusTag>
                      </div>
                      <div style={{ fontSize: 15.5, fontWeight: 750, color: 'var(--lg-ink)' }}>
                        {title} · 通道 {r.channel}
                      </div>
                      <div className="lg-list-sub">
                        {r.deviceName || r.deviceSn} · 操作人 {r.operatorName || '自动任务'}
                      </div>
                      <div className="lg-list-sub">SN {r.deviceSn}</div>
                      {r.source === 'hold' || r.source === 'release' ? (
                        <div className="lg-list-sub">控制模式变更，未下发开关命令</div>
                      ) : (
                        <div className="lg-list-sub">
                          设备回报：{r.actualState == null ? '尚未确认' : r.actualState ? '开启' : '关闭'}
                        </div>
                      )}
                      {r.errorMessage && (
                        <div style={{ fontSize: 12.5, color: 'var(--lg-red)', marginTop: 4 }}>{r.errorMessage}</div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', flex: 'none' }}>
                      <div className="lg-muted" style={{ fontSize: 11.5 }}>
                        {fmtDateTime(r.createdAt)}
                      </div>
                      <Link
                        className="lg-sec-link"
                        style={{ marginTop: 6, fontSize: 12.5 }}
                        to={`/h5/${cid}/devices?deviceSn=${encodeURIComponent(r.deviceSn)}`}
                      >
                        关联设备
                        <Icon name="chevR" size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        }}
      />

      <Sheet
        title="记录筛选"
        visible={open}
        close={() => setOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="lg-btn lg-btn-ghost"
              style={{ flex: '0 0 108px' }}
              onClick={() => {
                patch({ siteId: '', deviceSn: '', source: '', status: '', start: '', end: '', range: '' })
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

import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, DatePicker, Input, Select, Space, Table, Tag, Typography } from 'antd'
import type { Dayjs } from 'dayjs'
import { useState } from 'react'
import { api, type Schemas, unwrap } from '@/api/client'
import { SlicePager } from '@/components/SlicePager'
import { dayjs, fmtDateTime } from '@/lib/time'

type LogRecord = Schemas['DtoSystemLog']

const LEVEL_COLORS: Record<string, string> = {
  debug: 'default',
  info: 'blue',
  warn: 'orange',
  error: 'red',
}

const LEVEL_OPTIONS = [
  { value: 'debug', label: 'DEBUG' },
  { value: 'info', label: 'INFO' },
  { value: 'warn', label: 'WARN' },
  { value: 'error', label: 'ERROR' },
]

const PAGE_SIZE = 50

export default function AdminLogsPage() {
  const [level, setLevel] = useState<string>()
  const [scope, setScope] = useState('')
  const [deviceSn, setDeviceSn] = useState('')
  const [requestId, setRequestId] = useState('')
  const [keyword, setKeyword] = useState('')
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(() => [dayjs().subtract(24, 'hour'), null])

  const [applied, setApplied] = useState(() => ({
    level: undefined as string | undefined,
    scope: '',
    deviceSn: '',
    requestId: '',
    keyword: '',
    from: dayjs().subtract(24, 'hour').toISOString() as string | undefined,
    to: undefined as string | undefined,
  }))
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const pageIdx = cursors.length - 1
  const cursor = cursors[pageIdx]

  const query = useQuery({
    queryKey: ['admin', 0, 'logs', applied, cursor],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/admin/logs', {
          params: {
            query: {
              level: applied.level as 'debug' | 'info' | 'warn' | 'error' | undefined,
              scope: applied.scope || undefined,
              deviceSn: applied.deviceSn || undefined,
              requestId: applied.requestId || undefined,
              keyword: applied.keyword || undefined,
              from: applied.from,
              to: applied.to,
              pageSize: PAGE_SIZE,
              cursor,
            },
          },
          signal,
        }),
      ),
  })

  const search = () => {
    setCursors([undefined])
    setApplied({
      level,
      scope: scope.trim(),
      deviceSn: deviceSn.trim(),
      requestId: requestId.trim(),
      keyword: keyword.trim(),
      from: range?.[0]?.toISOString(),
      to: range?.[1]?.toISOString(),
    })
  }

  const reset = () => {
    const defaultFrom = dayjs().subtract(24, 'hour')
    setLevel(undefined)
    setScope('')
    setDeviceSn('')
    setRequestId('')
    setKeyword('')
    setRange([defaultFrom, null])
    setCursors([undefined])
    setApplied({
      level: undefined,
      scope: '',
      deviceSn: '',
      requestId: '',
      keyword: '',
      from: defaultFrom.toISOString(),
      to: undefined,
    })
  }

  const records = query.data?.records ?? []
  const hasMore = Boolean(query.data?.hasMore && query.data?.nextCursor)

  return (
    <Card variant="borderless" className="layout-fill">
      <div className="layout-fill gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            allowClear
            placeholder="级别"
            className="w-28"
            value={level}
            onChange={setLevel}
            options={LEVEL_OPTIONS}
          />
          <Input
            allowClear
            placeholder="模块 (scope)"
            className="w-40"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            onPressEnter={search}
          />
          <Input
            allowClear
            placeholder="设备 SN"
            className="w-40"
            value={deviceSn}
            onChange={(e) => setDeviceSn(e.target.value)}
            onPressEnter={search}
          />
          <Input
            allowClear
            placeholder="Request ID"
            className="w-44"
            value={requestId}
            onChange={(e) => setRequestId(e.target.value)}
            onPressEnter={search}
          />
          <Input
            allowClear
            placeholder="关键字"
            className="w-44"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onPressEnter={search}
          />
          <DatePicker.RangePicker
            showTime
            allowEmpty={[true, true]}
            value={range}
            onChange={(v) => setRange(v)}
            placeholder={['开始时间', '结束时间']}
          />
          <Space>
            <Button type="primary" icon={<SearchOutlined />} onClick={search}>
              查询
            </Button>
            <Button onClick={reset}>重置</Button>
            <Button icon={<ReloadOutlined />} loading={query.isFetching} onClick={() => void query.refetch()}>
              刷新
            </Button>
          </Space>
        </div>

        {query.isError && (
          <Alert
            type="warning"
            showIcon
            title="查询系统日志失败（如未开启独立日志库 LogDB，该功能不可用）"
            description={query.error instanceof Error ? query.error.message : undefined}
          />
        )}

        <Table<LogRecord>
          size="small"
          rowKey="id"
          rootClassName="layout-fill"
          loading={query.isPending || query.isFetching}
          dataSource={records}
          pagination={false}
          scroll={{ x: 1000, y: 500 }}
          expandable={{
            rowExpandable: (r) =>
              Boolean(r.payloadHex || (r.attrs && Object.keys(r.attrs).length > 0) || r.requestId || r.remote),
            expandedRowRender: (r) => (
              <div className="space-y-2 text-xs">
                {r.requestId && (
                  <div>
                    <span className="text-fg-tertiary">Request ID：</span>
                    <Typography.Text copyable code>
                      {r.requestId}
                    </Typography.Text>
                  </div>
                )}
                {r.remote && (
                  <div>
                    <span className="text-fg-tertiary">Remote：</span>
                    <span className="font-mono">{r.remote}</span>
                  </div>
                )}
                {r.payloadHex && (
                  <div>
                    <span className="text-fg-tertiary">原始报文 ({r.payloadLen} B)：</span>
                    <pre className="mt-1 overflow-x-auto rounded bg-fill-tertiary p-2 font-mono">{r.payloadHex}</pre>
                  </div>
                )}
                {r.attrs && Object.keys(r.attrs).length > 0 && (
                  <div>
                    <span className="text-fg-tertiary">扩展属性：</span>
                    <pre className="mt-1 overflow-x-auto rounded bg-fill-tertiary p-2 font-mono">
                      {JSON.stringify(r.attrs, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ),
          }}
          columns={[
            { title: '时间', dataIndex: 'time', width: 170, render: fmtDateTime },
            {
              title: '级别',
              dataIndex: 'level',
              width: 80,
              render: (v: string) => <Tag color={LEVEL_COLORS[v] ?? 'default'}>{v.toUpperCase()}</Tag>,
            },
            {
              title: '模块',
              dataIndex: 'scope',
              width: 160,
              ellipsis: true,
              render: (v: string) => <span className="font-mono text-xs">{v || '—'}</span>,
            },
            {
              title: '设备 SN',
              dataIndex: 'deviceSn',
              width: 140,
              ellipsis: true,
              render: (v: string) => <span className="font-mono text-xs">{v || '—'}</span>,
            },
            { title: '消息', dataIndex: 'msg', ellipsis: true },
            {
              title: '用户 / 企业',
              width: 130,
              render: (_, r) =>
                r.userId || r.companyId ? (
                  <span className="text-fg-secondary text-xs">
                    {r.userId ? `U#${r.userId}` : '—'} / {r.companyId ? `C#${r.companyId}` : '—'}
                  </span>
                ) : (
                  <span className="text-fg-tertiary">—</span>
                ),
            },
          ]}
        />

        <SlicePager
          page={pageIdx + 1}
          pageSize={PAGE_SIZE}
          count={records.length}
          hasMore={hasMore}
          disabled={query.isFetching}
          pageSizeOptions={[PAGE_SIZE]}
          onChange={(nextPage) => {
            if (nextPage < pageIdx + 1) setCursors((c) => (c.length > 1 ? c.slice(0, -1) : c))
            else if (nextPage > pageIdx + 1 && query.data?.nextCursor) setCursors((c) => [...c, query.data?.nextCursor])
          }}
        />
      </div>
    </Card>
  )
}

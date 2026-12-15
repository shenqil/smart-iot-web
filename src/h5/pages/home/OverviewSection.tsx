import { formatUnprocessedCount, scopedUnprocessedCountQuery } from '@shared/api/alarm'
import { appDeviceSummaryQuery } from '@shared/api/device'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId, useCurrentCompany } from '@/hooks/session'
import { fmtDate } from '@/lib/time'
import { MetricGrid } from '../../components/metrics'
import { Card, Failure, Icon, Loading, Notice } from '../../ui'

function companyMeta(company: NonNullable<ReturnType<typeof useCurrentCompany>>) {
  const role = company.role === 'admin' ? '管理员' : '成员'
  const status = company.status === 'active' ? '正常' : '已停用'
  const expiry = company.expiredAt ? `有效期至 ${fmtDate(company.expiredAt)}` : '长期有效'
  return `${role} · ${status} · ${expiry}`
}

export function OverviewSection() {
  const cid = useCompanyId()
  const company = useCurrentCompany()
  const base = `/h5/${cid}`
  const summary = useQuery(appDeviceSummaryQuery(cid))
  const count = useQuery(scopedUnprocessedCountQuery(cid, {}))
  const stats = summary.data
  const pendingText = count.data ? formatUnprocessedCount(count.data) : '—'

  return (
    <>
      <Card>
        <div className="lg-row">
          <div className="lg-grow">
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--lg-ink)' }}>{company?.name ?? '当前企业'}</div>
            {company && (
              <div style={{ fontSize: 12.5, color: 'var(--lg-ink2)', marginTop: 4 }}>{companyMeta(company)}</div>
            )}
          </div>
          <Link className="lg-sec-link" to={`${base}/company-info`}>
            企业资料
            <Icon name="chevR" size={15} />
          </Link>
        </div>

        {summary.isPending ? (
          <div style={{ marginTop: 14 }}>
            <Loading />
          </div>
        ) : summary.isError && !stats ? (
          <div style={{ marginTop: 14 }}>
            <Failure
              error={summary.error}
              retry={() => {
                void summary.refetch()
              }}
            />
          </div>
        ) : (
          stats && (
            <>
              {summary.isError && (
                <div style={{ marginTop: 12 }}>
                  <Notice tone="warning">刷新失败，显示上次数据</Notice>
                </div>
              )}
              <MetricGrid
                items={[
                  { label: '园区', value: stats.siteCount, to: `${base}/sites` },
                  { label: '设备', value: stats.deviceCount, to: `${base}/device-list` },
                  { label: '待处理告警', value: pendingText, to: `${base}/alarm-list?processed=false` },
                ]}
              />
            </>
          )
        )}
      </Card>

      {count.data && count.data.count > 0 && (
        <Link className="lg-alert-banner lg-press" to={`${base}/alarm-list?processed=false`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#ffb340,#f07f13)' }}>
            <Icon name="alert" size={20} />
          </span>
          <span className="lg-grow">
            <b>待处理告警 {pendingText} 条</b>
            <span className="sub">越限、离线等异常等待确认处理</span>
          </span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
      )}
    </>
  )
}

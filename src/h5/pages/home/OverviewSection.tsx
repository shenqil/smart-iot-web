import { formatUnprocessedCount, scopedUnprocessedCountQuery } from '@shared/api/alarm'
import { appDeviceSummaryQuery } from '@shared/api/device'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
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
  const alarmCount = count.data?.count ?? 0
  const pendingText = count.data ? formatUnprocessedCount(count.data) : '—'

  const sentinelRef = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (el.offsetParent === null) return
        setStuck(!entry.isIntersecting && entry.boundingClientRect.top <= 0)
      },
      { threshold: 0 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div className={stuck ? 'lg-home-sticky-company is-stuck' : 'lg-home-sticky-company'} aria-hidden={!stuck}>
        <button
          type="button"
          className="lg-home-sticky-name lg-press"
          tabIndex={stuck ? 0 : -1}
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          <span className="lg-ellipsis">{company?.name ?? '当前企业'}</span>
        </button>

        <div className="lg-home-sticky-stats">
          {stats && (
            <>
              <Link className="lg-home-sticky-pill" to={`${base}/sites`} tabIndex={stuck ? 0 : -1}>
                园区 <b>{stats.siteCount}</b>
              </Link>
              <Link className="lg-home-sticky-pill" to={`${base}/device-list`} tabIndex={stuck ? 0 : -1}>
                设备 <b>{stats.deviceCount}</b>
              </Link>
            </>
          )}
          <Link
            className={alarmCount > 0 ? 'lg-home-sticky-pill is-alert' : 'lg-home-sticky-pill'}
            to={`${base}/alarm-list?processed=false`}
            tabIndex={stuck ? 0 : -1}
          >
            告警 <b>{pendingText}</b>
          </Link>
          <Link
            className="lg-home-sticky-more"
            to={`${base}/company-info`}
            aria-label="企业资料"
            tabIndex={stuck ? 0 : -1}
          >
            <Icon name="chevR" size={16} />
          </Link>
        </div>
      </div>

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
                  {
                    label: '待处理告警',
                    value: alarmCount > 0 ? <span style={{ color: 'var(--lg-red)' }}>{pendingText}</span> : pendingText,
                    to: `${base}/alarm-list?processed=false`,
                  },
                ]}
              />
            </>
          )
        )}
      </Card>
      <div ref={sentinelRef} className="lg-sticky-sentinel" aria-hidden="true" />
    </>
  )
}

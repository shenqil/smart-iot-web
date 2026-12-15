import { alarmsQuery, formatUnprocessedCount, scopedUnprocessedCountQuery } from '@shared/api/alarm'
import { appSiteSummaryQuery } from '@shared/api/device'
import { appSitesQuery, type SiteView, weatherQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { AlarmPreview } from '../../components/AlarmPreview'
import { Icon } from '../../components/Icon'
import { Card, Empty, Failure, Loading, Page, StatusTag } from '../../ui'

const SITE_STATUS: Record<string, { label: string; tone: 'neutral' | 'warning' }> = {
  inactive: { label: '停用', tone: 'neutral' },
  under_construction: { label: '建设中', tone: 'warning' },
}

export function SiteDetail({ id }: { id: number }) {
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const sites = useQuery(appSitesQuery(cid))
  const site = sites.data?.find((item) => item.id === id)

  return (
    <Page title={site?.name ?? '园区详情'}>
      {sites.isPending ? (
        <Loading />
      ) : sites.isError ? (
        <Failure error={sites.error} retry={() => void sites.refetch()} />
      ) : !site ? (
        <Card>
          <Empty title="园区不存在或已无权访问" icon="pin">
            <Link className="lg-sec-link" to={`${base}/sites`}>
              重新选择园区
            </Link>
          </Empty>
        </Card>
      ) : (
        <>
          <SiteHero site={site} />
          <SiteShortcuts siteId={id} />
          <SiteAlarms siteId={id} />
          <SiteProfile site={site} />
        </>
      )}
    </Page>
  )
}

function addressOf(site: SiteView) {
  return [site.province, site.city, site.district, site.address].filter(Boolean).join(' ') || '未填写地址'
}

function coverOf(site: SiteView) {
  return site.coverImage || site.images?.[0] || ''
}

function SiteHero({ site }: { site: SiteView }) {
  const cover = coverOf(site)
  const located = site.latitude != null && site.longitude != null
  const weather = useQuery({
    ...weatherQuery(site.latitude ?? 0, site.longitude ?? 0),
    enabled: located,
  })
  const current = weather.data
  const status = SITE_STATUS[site.status]

  return (
    <section className="lg-park-hero">
      {cover && (
        <img
          src={cover}
          alt=""
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.42,
          }}
        />
      )}
      <div className="lg-park-hero-info">
        {status && (
          <div style={{ marginBottom: 8 }}>
            <StatusTag tone={status.tone}>{status.label}</StatusTag>
          </div>
        )}
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 850, textShadow: '0 2px 12px rgba(4,52,38,.45)' }}>
          {site.name}
        </h1>
        <div className="lg-row" style={{ gap: 5, fontSize: 13, opacity: 0.94, marginTop: 6 }}>
          <Icon name="pin" size={15} />
          <span>{addressOf(site)}</span>
        </div>
        {current && (
          <div className="lg-tag-row" style={{ marginTop: 12 }}>
            <span className="lg-tag plain">
              {current.weather} {current.temperature}℃ · 湿度 {current.humidity}%{current.stale ? ' · 旧数据' : ''}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}

function SiteShortcuts({ siteId }: { siteId: number }) {
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const summary = useQuery(appSiteSummaryQuery(cid, siteId))
  const counts = useQuery(scopedUnprocessedCountQuery(cid, { siteId }))

  return (
    <>
      <div className="lg-stat-trio">
        <div className="lg-glass">
          <div className="v" style={{ color: 'var(--lg-green)' }}>
            {summary.data ? summary.data.deviceCount : '—'}
          </div>
          <div className="l">设备总数</div>
          {summary.isError && (
            <button
              type="button"
              className="lg-sec-link"
              style={{ fontSize: 11.5, minHeight: 24, marginTop: 2 }}
              onClick={() => void summary.refetch()}
            >
              重新加载
            </button>
          )}
        </div>
        <div className="lg-glass">
          <div
            className="v"
            style={{ color: counts.data && counts.data.count > 0 ? 'var(--lg-amber)' : 'var(--lg-green)' }}
          >
            {counts.data ? formatUnprocessedCount(counts.data) : '—'}
          </div>
          <div className="l">待处理告警</div>
        </div>
      </div>

      <div className="lg-entry-grid">
        <Link className="lg-glass lg-press" to={`${base}/map?siteId=${siteId}`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#38bdf8,#0284c7)' }}>
            <Icon name="pin" size={20} />
          </span>
          <span>设备分布</span>
        </Link>
        <Link className="lg-glass lg-press" to={`${base}/device-list?siteId=${siteId}`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#34d399,#059669)' }}>
            <Icon name="devices" size={20} />
          </span>
          <span>园区设备</span>
        </Link>
        <Link className="lg-glass lg-press" to={`${base}/alarm-list?siteId=${siteId}&processed=false`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#ffb340,#f07f13)' }}>
            <Icon name="bell" size={20} />
          </span>
          <span>园区告警</span>
        </Link>
      </div>
    </>
  )
}

function SiteAlarms({ siteId }: { siteId: number }) {
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const latest = useQuery(alarmsQuery(cid, { siteId, processed: 'false', pageSize: 3 }))

  return (
    <Card
      title="园区最新告警"
      extra={
        <Link className="lg-sec-link" to={`${base}/alarm-list?siteId=${siteId}&processed=false`}>
          查看全部
          <Icon name="chevR" size={15} />
        </Link>
      }
    >
      {latest.isPending ? (
        <Loading />
      ) : latest.isError ? (
        <Failure error={latest.error} retry={() => void latest.refetch()} />
      ) : latest.data?.records.length ? (
        latest.data.records.map((alarm, i) => (
          <div key={alarm.id}>
            {i > 0 && <div className="lg-divider" />}
            <AlarmPreview alarm={alarm} />
          </div>
        ))
      ) : (
        <Empty title="暂无未处理告警" icon="check" />
      )}
    </Card>
  )
}

function SiteProfile({ site }: { site: SiteView }) {
  const photos = (site.images ?? []).filter((url) => url !== coverOf(site))
  if (!site.description && !photos.length) return null
  return (
    <Card title="园区资料">
      {site.description && <p className="lg-hint">{site.description}</p>}
      {photos.map((url) => (
        <img
          key={url}
          src={url}
          alt={`${site.name}园区照片`}
          loading="lazy"
          style={{ width: '100%', borderRadius: 16, marginTop: 8, display: 'block' }}
        />
      ))}
    </Card>
  )
}

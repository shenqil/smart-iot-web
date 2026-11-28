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
  const cid = useCompanyId(),
    base = `/h5/${cid}`
  const sites = useQuery(appSitesQuery(cid)),
    site = sites.data?.find((item) => item.id === id)
  return (
    <Page title={site?.name ?? '园区'}>
      {sites.isPending ? (
        <Loading />
      ) : sites.isError ? (
        <Failure
          error={sites.error}
          retry={() => {
            void sites.refetch()
          }}
        />
      ) : !site ? (
        <Empty title="园区不存在或已无权访问">
          <Link to={`${base}/sites`}>重新选择园区</Link>
        </Empty>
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
    <section className="h5-site-head">
      {cover ? (
        <img className="h5-site-cover" src={cover} alt="" />
      ) : (
        <span className="h5-site-cover h5-site-cover-fallback">
          <Icon name="map" size={28} />
        </span>
      )}
      <div>
        {status && <StatusTag tone={status.tone}>{status.label}</StatusTag>}
        <h1>{site.name}</h1>
        <p>{addressOf(site)}</p>
        {current ? (
          <span className="h5-site-weather">
            {current.weather} {current.temperature}℃ · 湿度 {current.humidity}%{current.stale ? ' · 旧数据' : ''}
          </span>
        ) : located && weather.isFetched ? (
          <span className="h5-site-weather">天气暂不可用</span>
        ) : null}
      </div>
    </section>
  )
}

function SiteShortcuts({ siteId }: { siteId: number }) {
  const cid = useCompanyId(),
    base = `/h5/${cid}`
  const summary = useQuery(appSiteSummaryQuery(cid, siteId))
  const counts = useQuery(scopedUnprocessedCountQuery(cid, { siteId }))
  const alert = !!counts.data && counts.data.count > 0
  return (
    <>
      <div className="h5-site-stats">
        <div className="h5-site-stat">
          <Link to={`${base}/devices?siteId=${siteId}`}>
            <strong>{summary.data ? summary.data.deviceCount : '—'}</strong>
            <span>设备</span>
          </Link>
          {summary.isError && (
            <button
              type="button"
              onClick={() => {
                void summary.refetch()
              }}
            >
              重新加载
            </button>
          )}
        </div>
        <div className={alert ? 'h5-site-stat is-alert' : 'h5-site-stat'}>
          <Link to={`${base}/alarms?siteId=${siteId}&processed=false`}>
            <strong>{counts.data ? formatUnprocessedCount(counts.data) : '—'}</strong>
            <span>未处理告警</span>
          </Link>
        </div>
      </div>
      <Link className="h5-site-map" to={`${base}/map?siteId=${siteId}`}>
        <Icon name="map" size={18} />
        <span>设备分布</span>
        <span aria-hidden="true">›</span>
      </Link>
    </>
  )
}

function SiteAlarms({ siteId }: { siteId: number }) {
  const cid = useCompanyId(),
    base = `/h5/${cid}`
  const latest = useQuery(alarmsQuery(cid, { siteId, processed: 'false', pageSize: 3 }))
  return (
    <Card title="园区最新告警" extra={<Link to={`${base}/alarms?siteId=${siteId}&processed=false`}>查看全部 ›</Link>}>
      {latest.isPending ? (
        <Loading />
      ) : latest.isError ? (
        <Failure
          error={latest.error}
          retry={() => {
            void latest.refetch()
          }}
        />
      ) : latest.data?.records.length ? (
        latest.data.records.map((alarm) => <AlarmPreview key={alarm.id} alarm={alarm} />)
      ) : (
        <Empty title="暂无未处理告警" />
      )}
    </Card>
  )
}

function SiteProfile({ site }: { site: SiteView }) {
  const photos = (site.images ?? []).filter((url) => url !== coverOf(site))
  if (!site.description && !photos.length) return null
  return (
    <Card title="园区资料">
      {site.description && <p className="h5-muted">{site.description}</p>}
      {photos.map((url) => (
        <img className="h5-site-photo" src={url} key={url} alt={`${site.name}园区照片`} loading="lazy" />
      ))}
    </Card>
  )
}

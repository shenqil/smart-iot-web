import { formatUnprocessedCount, scopedUnprocessedCountQuery } from '@shared/api/alarm'
import { queryClient } from '@shared/queryClient'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { Icon, Page, PullRefresh } from '../ui'
import { AlarmPreviewSection } from './home/AlarmPreviewSection'
import { DistributionSection } from './home/DistributionSection'
import { FavoritesSection } from './home/FavoritesSection'
import { OverviewSection } from './home/OverviewSection'
import { RecentSection } from './home/RecentSection'
import { SitesSection } from './home/SitesSection'

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return '上午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export default function HomePage() {
  const cid = useCompanyId()
  const me = useMe()
  const count = useQuery(scopedUnprocessedCountQuery(cid, {}))
  const badge = count.data && count.data.count > 0 ? formatUnprocessedCount(count.data) : null

  return (
    <Page header={false} title="首页">
      <PullRefresh
        onRefresh={async () => {
          await queryClient.invalidateQueries({ queryKey: ['app', cid] })
        }}
      >
        <div className="lg-home-top">
          <div>
            <div style={{ fontSize: 13, opacity: 0.9, textShadow: '0 1px 8px rgba(4,52,38,.4)' }}>
              {greeting()}，{me.nickname || me.username}
            </div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 2, textShadow: '0 2px 12px rgba(4,52,38,.4)' }}>
              智能物联网
            </div>
          </div>
          <Link className="lg-bell-btn lg-press" to={`/h5/${cid}/alarm-list?processed=false`} aria-label="未处理告警">
            <Icon name="bell" size={21} />
            {badge && <span className="lg-bell-badge">{badge}</span>}
          </Link>
        </div>

        <OverviewSection />
        <DistributionSection />
        <AlarmPreviewSection />
        <FavoritesSection />
        <SitesSection />
        <RecentSection />
      </PullRefresh>
    </Page>
  )
}

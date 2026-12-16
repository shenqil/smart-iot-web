import { queryClient } from '@shared/queryClient'
import { useCompanyId, useMe } from '@/hooks/session'
import { Page, PullRefresh } from '../ui'
import { DistributionSection } from './home/DistributionSection'
import { FavoritesSection } from './home/FavoritesSection'
import { OverviewSection } from './home/OverviewSection'
import { RecentSection } from './home/RecentSection'
import { SitesSection } from './home/SitesSection'
import { WeatherSection } from './home/WeatherSection'

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return '上午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export default function HomePage() {
  const cid = useCompanyId()
  const me = useMe()

  return (
    <Page header={false} title="首页">
      <PullRefresh
        onRefresh={async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['app', cid] }),
            queryClient.invalidateQueries({ queryKey: ['common', 'weather'] }),
          ])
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
        </div>

        <WeatherSection />
        <OverviewSection />
        <DistributionSection />
        <FavoritesSection />
        <SitesSection />
        <RecentSection />
      </PullRefresh>
    </Page>
  )
}

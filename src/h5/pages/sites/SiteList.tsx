import { appSitesQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { useCompanyId } from '@/hooks/session'
import { SitePreview } from '../../components/SiteCard'
import { Card, Empty, Failure, Loading, Page } from '../../ui'

export function SiteList() {
  const cid = useCompanyId()
  const query = useQuery(appSitesQuery(cid))
  return (
    <Page title="全部园区">
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Failure error={query.error} retry={() => void query.refetch()} />
      ) : query.data?.length ? (
        <Card className="lg-card-tight">
          {query.data.map((site, i) => (
            <div key={site.id}>
              {i > 0 && <div className="lg-divider" />}
              <SitePreview site={site} />
            </div>
          ))}
        </Card>
      ) : (
        <Card>
          <Empty title="暂无园区" icon="pin" />
        </Card>
      )}
    </Page>
  )
}

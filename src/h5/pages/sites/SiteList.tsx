import { appSitesQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { useCompanyId } from '@/hooks/session'
import { SitePreview } from '../../components/SiteCard'
import { Empty, Failure, Loading, Page } from '../../ui'

export function SiteList() {
  const cid = useCompanyId()
  const query = useQuery(appSitesQuery(cid))
  return (
    <Page title="我的园区">
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Failure
          error={query.error}
          retry={() => {
            void query.refetch()
          }}
        />
      ) : query.data?.length ? (
        query.data.map((site) => <SitePreview key={site.id} site={site} />)
      ) : (
        <Empty title="暂无园区" />
      )}
    </Page>
  )
}

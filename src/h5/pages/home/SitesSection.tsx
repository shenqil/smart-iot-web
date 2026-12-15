import { appSitesQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { SitePreview } from '../../components/SiteCard'
import { Card, Empty, Failure, Icon, Loading } from '../../ui'

export function SitesSection() {
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const sites = useQuery(appSitesQuery(cid))

  return (
    <Card
      title="我的园区"
      extra={
        <Link className="lg-sec-link" to={`${base}/sites`}>
          全部园区
          <Icon name="chevR" size={15} />
        </Link>
      }
    >
      {sites.isPending ? (
        <Loading />
      ) : sites.isError ? (
        <Failure
          error={sites.error}
          retry={() => {
            void sites.refetch()
          }}
        />
      ) : !sites.data?.length ? (
        <Empty title="暂无可查看的园区" icon="pin">
          请联系企业管理员创建园区并挂载设备
        </Empty>
      ) : (
        sites.data.slice(0, 6).map((site, i) => (
          <div key={site.id}>
            {i > 0 && <div className="lg-divider" />}
            <SitePreview site={site} />
          </div>
        ))
      )}
    </Card>
  )
}

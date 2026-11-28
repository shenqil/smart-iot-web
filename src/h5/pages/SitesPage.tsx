import { useParams } from 'react-router'
import { SiteDetail } from './sites/SiteDetail'
import { SiteList } from './sites/SiteList'

export default function SitesPage() {
  const { siteId } = useParams()
  return siteId ? <SiteDetail id={Number(siteId)} /> : <SiteList />
}

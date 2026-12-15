import { appSiteSummaryQuery } from '@shared/api/device'
import type { SiteView } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { useInView } from '@/hooks/useInView'
import { Icon } from './Icon'

export function SitePreview({ site }: { site: SiteView }) {
  const cid = useCompanyId()
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '120px', triggerOnce: true })
  const q = useQuery({ ...appSiteSummaryQuery(cid, site.id), enabled: inView })
  const s = q.data
  const addr = [site.city, site.district, site.address].filter(Boolean).join(' ') || '园区资料待完善'

  return (
    <div ref={ref}>
      <Link className="lg-list-row" to={`/h5/${cid}/sites/${site.id}`}>
        <span
          className="lg-tile"
          style={{
            background: 'linear-gradient(150deg,#34d399,#0b7a58)',
            overflow: 'hidden',
          }}
        >
          {site.coverImage ? (
            <img
              src={site.coverImage}
              alt=""
              loading="lazy"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Icon name="pin" size={22} />
          )}
        </span>
        <span className="lg-grow">
          <span className="lg-list-name lg-ellipsis">{site.name}</span>
          <span className="lg-list-sub lg-ellipsis">
            {addr} · {q.isError ? '统计暂不可用' : s ? `设备 ${s.deviceCount} 台` : '加载中…'}
          </span>
        </span>
        <span className="lg-chev">
          <Icon name="chevR" size={16} />
        </span>
      </Link>
    </div>
  )
}

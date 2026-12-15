import { Link } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { preferenceKey, useMobilePreferences } from '../../preferences'
import { Card, Icon } from '../../ui'

export function RecentSection() {
  const cid = useCompanyId()
  const me = useMe()
  const base = `/h5/${cid}`
  const entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])
  if (!entry?.recent.length) return null

  return (
    <Card
      title="最近访问"
      extra={
        <Link className="lg-sec-link" to={`${base}/devices?mode=recent`}>
          查看全部
          <Icon name="chevR" size={15} />
        </Link>
      }
    >
      {entry.recent.slice(0, 5).map((d, i) => (
        <div key={d.deviceSn}>
          {i > 0 && <div className="lg-divider" />}
          <Link
            className="lg-list-row"
            to={`${base}/devices?deviceSn=${encodeURIComponent(d.deviceSn)}${d.siteId ? `&siteId=${d.siteId}` : ''}`}
          >
            <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#38bdf8,#0284c7)' }}>
              <Icon name="history" size={18} />
            </span>
            <span className="lg-grow">
              <span className="lg-list-name lg-ellipsis">{d.name}</span>
              <span className="lg-list-sub">{d.deviceSn}</span>
            </span>
            <span className="lg-chev">
              <Icon name="chevR" size={16} />
            </span>
          </Link>
        </div>
      ))}
    </Card>
  )
}

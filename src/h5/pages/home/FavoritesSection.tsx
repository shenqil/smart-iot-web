import { Link } from 'react-router'
import { useCompanyId, useMe } from '@/hooks/session'
import { DeviceBookmarkCard } from '../../deviceCards'
import { preferenceKey, useMobilePreferences } from '../../preferences'
import { Card, Empty, Icon } from '../../ui'

export function FavoritesSection() {
  const cid = useCompanyId()
  const me = useMe()
  const base = `/h5/${cid}`
  const entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])

  return (
    <Card
      title="我的关注"
      extra={
        <Link className="lg-sec-link" to={`${base}/devices?mode=favorites`}>
          管理
          <Icon name="chevR" size={15} />
        </Link>
      }
    >
      {!entry?.favorites.length ? (
        <Empty title="关注常用设备，快速查看读数" icon="heart">
          <div>把常看的设备加入关注，首页直达</div>
          <Link className="lg-sec-link" style={{ marginTop: 8 }} to={`${base}/device-list`}>
            去选择设备
            <Icon name="chevR" size={15} />
          </Link>
        </Empty>
      ) : (
        <div className="lg-metric-grid" style={{ marginBottom: 0 }}>
          {entry.favorites.slice(0, 4).map((d) => (
            <DeviceBookmarkCard key={d.deviceSn} bookmark={d} />
          ))}
        </div>
      )}
    </Card>
  )
}

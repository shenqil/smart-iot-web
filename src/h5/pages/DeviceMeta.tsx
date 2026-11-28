import { Link } from 'react-router'
import { Icon } from '../components/Icon'

/** 启用、停用、故障。列表和资料页用同一套说法。 */
export function deviceUseLabel(status: string | undefined) {
  if (status === 'active') return '启用'
  if (status === 'inactive') return '停用'
  if (status === 'fault') return '故障'
  return ''
}

/** 顶栏已经放了设备名和在线状态。这里放园区、序列号、启停，以及各页签都能走到的告警和记录。 */
export function DeviceMeta({
  siteName,
  deviceSn,
  status,
  favorite,
  onFavorite,
  detailTo,
  alarmsTo,
  recordsTo,
}: {
  siteName?: string
  deviceSn: string
  status?: string
  favorite: boolean
  onFavorite: () => void
  detailTo: string
  alarmsTo: string
  recordsTo: string
}) {
  const use = deviceUseLabel(status)
  return (
    <div className="h5-device-meta">
      <p>{[siteName, `SN ${deviceSn}`, use].filter(Boolean).join(' · ')}</p>
      <div className="h5-device-actions">
        <Link to={alarmsTo} className="h5-icon-button" aria-label="告警">
          <Icon name="alarms" size={20} />
        </Link>
        <Link to={recordsTo} className="h5-icon-button" aria-label="记录">
          <Icon name="record" size={20} />
        </Link>
        <button
          type="button"
          className={`h5-icon-button${favorite ? ' is-on' : ''}`}
          aria-pressed={favorite}
          aria-label={favorite ? '已关注' : '关注'}
          onClick={onFavorite}
        >
          <Icon name={favorite ? 'starFill' : 'star'} size={20} />
        </button>
        <Link to={detailTo} className="h5-icon-button" aria-label="详情">
          <Icon name="detail" size={20} />
        </Link>
      </div>
    </div>
  )
}

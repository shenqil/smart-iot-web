import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'

/** 启用、停用、故障。列表和资料页用同一套说法。 */
export function deviceUseLabel(status: string | undefined, onlineState?: string) {
  if (onlineState === 'fault') return '故障'
  if (status === 'active') return '启用'
  if (status === 'inactive') return '停用'
  return status ?? ''
}

/** 嵌入设备卡片底部的纯图标快捷操作栏：告警 / 记录 / 关注 / 详情 / 切换设备 */
export function DeviceMeta({
  favorite,
  onFavorite,
  detailTo,
  alarmsTo,
  recordsTo,
  extraAction,
  onSwitch,
}: {
  favorite: boolean
  onFavorite: () => void
  detailTo: string
  alarmsTo: string
  recordsTo: string
  extraAction?: ReactNode
  onSwitch?: () => void
}) {
  return (
    <div className="lg-card-actions" role="toolbar" aria-label="设备快捷操作">
      <Link to={alarmsTo} className="lg-card-action lg-press" aria-label="告警" title="告警">
        <Icon name="bell" size={19} />
      </Link>
      <Link to={recordsTo} className="lg-card-action lg-press" aria-label="记录" title="记录">
        <Icon name="record" size={19} />
      </Link>
      <button
        type="button"
        className={`lg-card-action lg-press${favorite ? ' is-fav' : ''}`}
        aria-pressed={favorite}
        aria-label={favorite ? '已关注' : '关注'}
        title={favorite ? '取消关注' : '关注'}
        onClick={onFavorite}
      >
        <Icon name={favorite ? 'heartFill' : 'heart'} size={19} />
      </button>
      <Link to={detailTo} className="lg-card-action lg-press" aria-label="详情" title="详情">
        <Icon name="detail" size={19} />
      </Link>
      {extraAction}
      {onSwitch && (
        <button type="button" className="lg-card-action lg-press" aria-label="切换" title="切换设备" onClick={onSwitch}>
          <Icon name="switch" size={19} />
        </button>
      )}
    </div>
  )
}

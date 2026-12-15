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

/** 液态玻璃快捷操作栏：告警 / 记录 / 关注 / 详情 / 切换设备 */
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
    <div className="lg-action-row">
      <Link to={alarmsTo} className="lg-glass lg-press">
        <span style={{ color: 'var(--lg-green)' }}>
          <Icon name="bell" size={20} />
        </span>
        <span>告警</span>
      </Link>
      <Link to={recordsTo} className="lg-glass lg-press">
        <span style={{ color: 'var(--lg-green)' }}>
          <Icon name="record" size={20} />
        </span>
        <span>记录</span>
      </Link>
      <button
        type="button"
        className="lg-glass lg-press"
        aria-pressed={favorite}
        style={favorite ? { color: 'var(--lg-red)' } : undefined}
        onClick={onFavorite}
      >
        <span style={{ color: favorite ? '#e2483a' : 'var(--lg-green)' }}>
          <Icon name={favorite ? 'heartFill' : 'heart'} size={20} />
        </span>
        <span>{favorite ? '已关注' : '关注'}</span>
      </button>
      <Link to={detailTo} className="lg-glass lg-press">
        <span style={{ color: 'var(--lg-green)' }}>
          <Icon name="detail" size={20} />
        </span>
        <span>详情</span>
      </Link>
      {extraAction}
      {onSwitch && (
        <button type="button" className="lg-glass lg-press" onClick={onSwitch}>
          <span style={{ color: 'var(--lg-green)' }}>
            <Icon name="switch" size={20} />
          </span>
          <span>切换</span>
        </button>
      )}
    </div>
  )
}

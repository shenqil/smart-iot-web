import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'

/** 启用、停用、故障。列表和资料页用同一套说法。 */
export function deviceUseLabel(status: string | undefined) {
  if (status === 'active') return '启用'
  if (status === 'inactive') return '停用'
  if (status === 'fault') return '故障'
  return ''
}

/** 顶栏展示设备名与 SN；吸顶操作栏左侧展示在线与异常状态，右侧统一排布功能图标与切换入口。 */
export function DeviceMeta({
  online,
  status,
  favorite,
  onFavorite,
  detailTo,
  alarmsTo,
  recordsTo,
  extraAction,
  onSwitch,
}: {
  online?: boolean
  status?: string
  favorite: boolean
  onFavorite: () => void
  detailTo: string
  alarmsTo: string
  recordsTo: string
  extraAction?: ReactNode
  onSwitch?: () => void
}) {
  const known = online !== undefined
  const onlineLabel = !known ? '未知' : online ? '在线' : '离线'
  const onlineIcon = !known ? 'unknown' : online ? 'online' : 'offline'
  const abnormalUse = status === 'inactive' || status === 'fault' ? deviceUseLabel(status) : ''
  return (
    <div className="h5-device-meta">
      <div className="h5-device-status-group">
        <span className={`h5-device-online${online ? ' is-on' : ''}${known ? '' : ' is-unknown'}`}>
          <Icon name={onlineIcon} size={14} />
          <span>{onlineLabel}</span>
        </span>
        {abnormalUse && (
          <span className={`h5-device-use-tag${status === 'fault' ? ' is-fault' : ''}`}>{abnormalUse}</span>
        )}
      </div>
      <div className="h5-device-actions">
        <Link to={alarmsTo} className="h5-icon-button" aria-label="告警">
          <Icon name="alarms" size={19} />
        </Link>
        <Link to={recordsTo} className="h5-icon-button" aria-label="记录">
          <Icon name="record" size={19} />
        </Link>
        <button
          type="button"
          className={`h5-icon-button${favorite ? ' is-on' : ''}`}
          aria-pressed={favorite}
          aria-label={favorite ? '已关注' : '关注'}
          onClick={onFavorite}
        >
          <Icon name={favorite ? 'starFill' : 'star'} size={19} />
        </button>
        <Link to={detailTo} className="h5-icon-button" aria-label="详情">
          <Icon name="detail" size={19} />
        </Link>
        {extraAction}
        {onSwitch && (
          <>
            <span className="h5-device-actions-divider" aria-hidden="true" />
            <button type="button" className="h5-icon-button" aria-label="切换设备" onClick={onSwitch}>
              <Icon name="switch" size={19} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

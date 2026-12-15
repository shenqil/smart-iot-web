import type { AlarmView } from '@shared/api/alarm'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { fmtDateTime } from '@/lib/time'
import { Icon } from './Icon'

const LEVELS = ['', '紧急', '重要', '警告', '提示']

export function AlarmPreview({ alarm }: { alarm: AlarmView }) {
  const cid = useCompanyId()
  const severe = alarm.level <= 2
  return (
    <Link className="lg-list-row" style={{ alignItems: 'flex-start' }} to={`/h5/${cid}/alarms/${alarm.id}`}>
      <span
        className="lg-tile lg-tile-sm"
        style={{
          background: severe ? 'linear-gradient(150deg,#fb7185,#e11d48)' : 'linear-gradient(150deg,#ffb340,#f07f13)',
        }}
      >
        <Icon name="alert" size={18} />
      </span>
      <span className="lg-grow">
        <span className="lg-tag-row" style={{ marginBottom: 4 }}>
          <span className={`lg-tag ${severe ? 'severe' : 'warn'}`}>{LEVELS[alarm.level] ?? '告警'}</span>
          <span className="lg-tag plain">{alarm.processed ? '已处理' : '未处理'}</span>
        </span>
        <span className="lg-list-name lg-ellipsis">{alarm.description || '设备告警'}</span>
        <span className="lg-list-sub">
          {alarm.deviceName || alarm.deviceSn} · {fmtDateTime(alarm.lastAlarmAt)}
        </span>
      </span>
      <span className="lg-chev" style={{ marginTop: 6 }}>
        <Icon name="chevR" size={16} />
      </span>
    </Link>
  )
}

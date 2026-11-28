import type { AlarmView } from '@shared/api/alarm'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { fmtDateTime } from '@/lib/time'

const LEVELS = ['', '紧急', '重要', '警告', '提示']

export function AlarmPreview({ alarm }: { alarm: AlarmView }) {
  const cid = useCompanyId()
  return (
    <Link className="h5-alarm-preview" to={`/h5/${cid}/alarms/${alarm.id}`}>
      <span className={`h5-level level-${alarm.level}`}>{LEVELS[alarm.level] ?? '告警'}</span>
      <div>
        <strong>{alarm.description || '设备告警'}</strong>
        <small>
          {alarm.deviceName} · {fmtDateTime(alarm.lastAlarmAt)}
        </small>
      </div>
      <span>›</span>
    </Link>
  )
}

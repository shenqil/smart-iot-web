import { alarmsQuery } from '@shared/api/alarm'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useCompanyId } from '@/hooks/session'
import { AlarmPreview } from '../../components/AlarmPreview'
import { Card, Empty, Failure, Icon, Loading } from '../../ui'

export function AlarmPreviewSection() {
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const alarms = useQuery(alarmsQuery(cid, { processed: 'false', pageSize: 3 }))

  return (
    <Card
      title="待处理告警"
      extra={
        <Link className="lg-sec-link" to={`${base}/alarm-list?processed=false`}>
          查看全部
          <Icon name="chevR" size={15} />
        </Link>
      }
    >
      {alarms.isPending ? (
        <Loading />
      ) : alarms.isError ? (
        <Failure
          error={alarms.error}
          retry={() => {
            void alarms.refetch()
          }}
        />
      ) : !alarms.data?.records.length ? (
        <Empty title="暂无未处理告警" icon="check">
          当前园区设备运行平稳
        </Empty>
      ) : (
        alarms.data.records.map((alarm, i) => (
          <div key={alarm.id}>
            {i > 0 && <div className="lg-divider" />}
            <AlarmPreview alarm={alarm} />
          </div>
        ))
      )}
    </Card>
  )
}

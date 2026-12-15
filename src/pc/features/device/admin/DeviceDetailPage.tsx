import { DeleteOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { confirmAction } from '@/lib/confirm'
import { adminDeviceConfigApi } from '../config/api'
import { DeviceConfigPage } from '../config/DeviceConfigPage'
import { adminDeviceApi, adminDeviceKeys } from './api'

/** 平台 · 设备配置页 = 基础/传感器/继电器/摄像头配置 + 删除 */
export default function DeviceDetailPage() {
  const sn = useParams().sn ?? ''
  const navigate = useNavigate()
  const qc = useQueryClient()
  return (
    <DeviceConfigPage
      cfg={adminDeviceConfigApi}
      deviceSn={sn}
      backTo="/admin/devices"
      headerExtra={(d) => (
        <Button
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() =>
            confirmAction({
              title: `删除设备「${d.name}」？`,
              content: '将同时清除企业归属与园区挂载，在线设备会被断开；告警与操作记录保留。此操作不可恢复。',
              okText: '删除',
              onOk: () => adminDeviceApi.remove([sn]),
              successText: '设备已删除',
              onDone: () => {
                navigate('/admin/devices', { replace: true })
                qc.removeQueries({ queryKey: ['admin', 0, 'devices', 'detail', sn] })
                qc.invalidateQueries({ queryKey: adminDeviceKeys.list })
              },
            })
          }
        >
          删除
        </Button>
      )}
    />
  )
}

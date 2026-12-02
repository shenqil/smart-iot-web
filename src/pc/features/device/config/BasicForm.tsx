import { Alert, Button, Descriptions, Form } from 'antd'
import { useEffect } from 'react'
import { type LngLat, toLngLat } from '@/components/map/LocationPicker'
import { fmtDateTime } from '@/lib/time'
import type { DeviceDetail, DeviceUpdateBody } from './api'
import { BasicFields } from './BasicFields'

// 状态多一个只读的 fault (系统判定损坏)，提交时不回传
type FormValues = Omit<DeviceUpdateBody, 'name' | 'longitude' | 'latitude' | 'status'> & {
  name: string
  location?: LngLat
  status?: DeviceDetail['status']
}

const toForm = (d: DeviceDetail): FormValues => ({
  name: d.name,
  description: d.description,
  deviceTypeId: d.deviceTypeId ?? undefined,
  readInterval: d.readInterval,
  location: toLngLat(d),
  coverImage: d.coverImage,
  macAddress: d.macAddress,
  simCard: d.simCard,
  status: d.status,
  sync: {
    enabled: d.sync?.enabled ?? false,
    provider: d.sync?.provider ?? 'xph',
    remoteDeviceId: d.sync?.remoteDeviceId ?? '',
  },
})

/** 基本信息：接口为部分更新 (未传不修改)，提交时带上可修改字段；设备类型登记后不可修改，不随表单提交；清空的坐标显式传 null */
export function BasicForm({
  device,
  saving,
  onSave,
  onDirtyChange,
  isVideo = false,
  onDeviceTypeChange,
}: {
  device: DeviceDetail
  saving: boolean
  onSave: (b: DeviceUpdateBody) => Promise<unknown>
  onDirtyChange?: (dirty: boolean) => void
  isVideo?: boolean
  onDeviceTypeChange?: (id: number | null | undefined) => void
}) {
  const [form] = Form.useForm<FormValues>()
  useEffect(() => {
    form.setFieldsValue(toForm(device))
    onDirtyChange?.(false)
  }, [device, form, onDirtyChange])

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <Form<FormValues>
        form={form}
        layout="vertical"
        className="max-w-2xl"
        requiredMark="optional"
        onValuesChange={(changed) => {
          onDirtyChange?.(true)
          if ('deviceTypeId' in changed) {
            onDeviceTypeChange?.(changed.deviceTypeId)
          }
        }}
        onFinish={async ({ location, status, deviceTypeId: _deviceTypeId, sync, ...v }) => {
          await onSave({
            ...v,
            readInterval: v.readInterval ?? device.readInterval ?? 60,
            // 损坏 (fault) 只能由系统设置：未改为启用 / 停用时不提交状态
            ...(status === 'fault' ? {} : { status }),
            ...(!isVideo && (device.sync != null || sync?.enabled)
              ? {
                  sync: {
                    enabled: Boolean(sync?.enabled),
                    provider: sync?.provider ?? 'xph',
                    remoteDeviceId: sync?.remoteDeviceId?.trim() ?? '',
                  },
                }
              : {}),
            name: v.name.trim(),
            longitude: location ? location[0] : null,
            latitude: location ? location[1] : null,
          })
        }}
      >
        {device.status === 'fault' && (
          <Alert
            className="mb-4"
            type="error"
            showIcon
            title="设备已被系统标记为损坏"
            description="设备上报的传感器 / 继电器路数少于登记的通道数，已断开且不能接入 (详情见告警记录)。通道数登记后不可修改：请更换为相符的设备，或删除后按实际规格重新登记；处理后把状态改为「启用」并保存，设备重连即可上线。"
          />
        )}
        <BasicFields
          showFault={device.status === 'fault'}
          isVideo={isVideo}
          disableDeviceType
          onDeviceTypeChange={onDeviceTypeChange}
        />
        <Button type="primary" htmlType="submit" loading={saving}>
          保存基本信息
        </Button>
      </Form>
      <Descriptions column={1} size="small" bordered title="规格 (登记后不可修改)">
        <Descriptions.Item label="设备 SN">
          <span className="font-mono">{device.deviceSn}</span>
        </Descriptions.Item>
        {!isVideo && <Descriptions.Item label="传感器通道数">{device.sensorChannels}</Descriptions.Item>}
        {!isVideo && <Descriptions.Item label="继电器通道数">{device.relayChannels}</Descriptions.Item>}
        <Descriptions.Item label="创建时间">{fmtDateTime(device.createdAt)}</Descriptions.Item>
        <Descriptions.Item label="更新时间">{fmtDateTime(device.updatedAt)}</Descriptions.Item>
      </Descriptions>
    </div>
  )
}

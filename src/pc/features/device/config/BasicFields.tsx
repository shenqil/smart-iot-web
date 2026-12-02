import { Form, Input, InputNumber, Radio, Select, Switch } from 'antd'
import { OssUpload } from '@/components/form/OssUpload'
import { LocationPicker } from '@/components/map/LocationPicker'
import { useDeviceTypes } from '@/features/dict/api'

export const SYNC_PROVIDER_OPTIONS = [{ value: 'xph', label: '新普惠 (xph)' }] as const

/** 设备基本信息字段 (登记与修改共用；SN 与通道数只在登记时填写) */
/** showFault：设备已被系统标记为损坏时显示 (不可选) 的"损坏"选项，人工只能改为启用 / 停用 */
export function BasicFields({
  showFault = false,
  isVideo = false,
  disableDeviceType = false,
  onDeviceTypeChange,
}: {
  showFault?: boolean
  isVideo?: boolean
  disableDeviceType?: boolean
  onDeviceTypeChange?: (id: number | null | undefined) => void
}) {
  const types = useDeviceTypes()
  const form = Form.useFormInstance()
  const syncEnabled = Form.useWatch(['sync', 'enabled'], form)
  return (
    <>
      <Form.Item
        name="name"
        label="设备名称"
        rules={[{ required: true, whitespace: true, message: '请输入名称' }, { max: 100 }]}
      >
        <Input />
      </Form.Item>
      <div className="grid grid-cols-2 gap-x-4">
        <Form.Item
          name="deviceTypeId"
          label="设备类型"
          tooltip={disableDeviceType ? '设备登记后不可修改类型' : undefined}
        >
          <Select
            allowClear={!disableDeviceType}
            disabled={disableDeviceType}
            placeholder="未分类"
            options={types.options}
            showSearch
            optionFilterProp="label"
            onChange={onDeviceTypeChange}
          />
        </Form.Item>
        {!isVideo && (
          <Form.Item
            name="readInterval"
            label="采集间隔 (秒)"
            tooltip="1~3600 秒；保存后立即生效"
            rules={[{ required: true, message: '请输入采集间隔' }]}
          >
            <InputNumber className="w-full" min={1} max={3600} precision={0} />
          </Form.Item>
        )}
      </div>
      {!isVideo && (
        <div className="mb-4 rounded-lg border border-black/8 bg-black/[0.015] p-3">
          <Form.Item
            name={['sync', 'enabled']}
            label="外部数据同步"
            valuePropName="checked"
            className={syncEnabled ? 'mb-3' : 'mb-0'}
            tooltip="开启后平台将按采集间隔自动从第三方平台拉取最新数据并入库，无需设备主动 TCP 上报"
          >
            <Switch checkedChildren="开启" unCheckedChildren="关闭" />
          </Form.Item>
          {syncEnabled && (
            <div className="grid grid-cols-2 gap-x-4">
              <Form.Item
                name={['sync', 'provider']}
                label="同步厂家"
                initialValue="xph"
                className="mb-0"
                rules={[{ required: true, message: '请选择同步厂家' }]}
              >
                <Select options={[...SYNC_PROVIDER_OPTIONS]} />
              </Form.Item>
              <Form.Item
                name={['sync', 'remoteDeviceId']}
                label="第三方设备 ID"
                className="mb-0"
                tooltip="留空时默认使用设备 SN 请求第三方接口"
                rules={[{ max: 64, message: '最多 64 个字符' }]}
              >
                <Input placeholder="留空默认使用设备 SN" />
              </Form.Item>
            </div>
          )}
        </div>
      )}
      <Form.Item name="location" label="安装位置">
        <LocationPicker />
      </Form.Item>
      <div className="grid grid-cols-2 gap-x-4">
        <Form.Item name="macAddress" label="MAC 地址" rules={[{ max: 30 }]}>
          <Input />
        </Form.Item>
        <Form.Item name="simCard" label="SIM 卡号 / ICCID" rules={[{ max: 30 }]}>
          <Input />
        </Form.Item>
      </div>
      <Form.Item
        name="status"
        label="状态"
        tooltip="停用的设备立即断开且不能接入；故障的设备更换为与规格相符的硬件后改为启用即可重新接入"
      >
        <Radio.Group
          optionType="button"
          options={[
            { value: 'active', label: '启用' },
            { value: 'inactive', label: '停用' },
            ...(showFault ? [{ value: 'fault', label: '损坏', disabled: true }] : []),
          ]}
        />
      </Form.Item>
      <Form.Item name="coverImage" label="封面图">
        <OssUpload scene="device-cover" />
      </Form.Item>
      <Form.Item name="description" label="描述" rules={[{ max: 2000 }]}>
        <Input.TextArea rows={3} />
      </Form.Item>
    </>
  )
}

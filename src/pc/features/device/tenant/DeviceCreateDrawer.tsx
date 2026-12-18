import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Form, Select } from 'antd'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { FormDrawer } from '@/components/form/FormDrawer'
import { fromLngLat, type LngLat } from '@/components/map/LocationPicker'
import { SITE_STATUS } from '@/components/StatusTag'
import { useDeviceTypes } from '@/features/dict/api'
import { tenantSitesAllQuery } from '@/features/site/tenant/api'
import { isVideoDeviceType } from '@/features/telemetry/lib/realtime'
import { useCompanyId } from '@/hooks/session'
import { invalidateTenant } from '@/lib/tenant'
import { BasicFields } from '../config/BasicFields'
import { SPEC_DEFAULTS, SpecFields } from '../config/SpecFields'
import { type DeviceTenantCreateBody, tenantDeviceApi } from './api'

type FormValues = Omit<DeviceTenantCreateBody, 'longitude' | 'latitude' | 'siteIds'> & {
  siteId?: number
  location?: LngLat
}

/**
 * 企业登记设备 (FRONTEND_DESIGN §4.3)：自动授权给本企业并挂载到所选园区 (仅选 1 个，必填)
 * SN 已存在 (平台已入库或其他企业已登记) 返回 409 DEVICE_ALREADY_REGISTERED → "设备已登记，请联系平台分配"
 */
export function DeviceCreateDrawer({
  open,
  defaultSiteId,
  onClose,
  onSaved,
}: {
  open: boolean
  /** 预选园区 (列表按园区筛选时) */
  defaultSiteId?: number
  onClose: () => void
  onSaved: (sn: string) => void
}) {
  const cid = useCompanyId()
  const qc = useQueryClient()
  const [form] = Form.useForm<FormValues>()
  const types = useDeviceTypes()
  const deviceTypeId = Form.useWatch('deviceTypeId', form)
  const isVideo = isVideoDeviceType(deviceTypeId != null ? types.byId.get(deviceTypeId)?.name : undefined)

  const sites = useQuery({ ...tenantSitesAllQuery(cid), enabled: open })
  const noSite = sites.isSuccess && sites.data.length === 0

  useEffect(() => {
    if (!open || defaultSiteId == null || !sites.data) return
    if (form.isFieldTouched('siteId') || form.getFieldValue('siteId') != null) return
    if (sites.data.some((s) => s.id === defaultSiteId)) {
      form.setFieldValue('siteId', defaultSiteId)
    }
  }, [open, defaultSiteId, sites.data, form])

  const submit = async ({ location, sync, siteId, ...v }: FormValues) => {
    const d = await tenantDeviceApi(cid).create({
      ...v,
      siteIds: siteId != null ? [siteId] : [],
      sensorChannels: v.sensorChannels ?? 16,
      relayChannels: v.relayChannels ?? 32,
      readInterval: v.readInterval ?? 60,
      deviceSn: v.deviceSn.trim(),
      name: v.name.trim(),
      ...(!isVideo && sync?.enabled
        ? {
            sync: {
              enabled: true,
              provider: sync.provider ?? 'xph',
              remoteDeviceId: sync.remoteDeviceId?.trim() ?? '',
            },
          }
        : {}),
      ...fromLngLat(location),
    })
    invalidateTenant(qc, cid, 'devices', 'sites', 'company')
    onSaved(d.deviceSn)
  }

  return (
    <FormDrawer<FormValues>
      form={form}
      open={open}
      title="登记设备"
      width={600}
      initialValues={SPEC_DEFAULTS}
      onClose={onClose}
      onSubmit={submit}
      conflictField="deviceSn"
      fieldMap={{ siteIds: 'siteId' }}
    >
      {noSite ? (
        <Alert
          className="mb-4"
          type="warning"
          showIcon
          title="还没有园区"
          description={
            <span>
              登记设备时必须挂载到园区，请先 <Link to={`/tenant/${cid}/sites?create=1`}>新建园区</Link>。
            </span>
          }
        />
      ) : (
        <Alert
          className="mb-4"
          type="info"
          showIcon
          title="设备登记后自动归属本企业并挂载到所选园区。如提示 SN 已登记，说明设备已在平台入库，请联系平台管理员分配。"
        />
      )}
      <SpecFields isVideo={isVideo} />
      <Form.Item
        name="siteId"
        label="挂载园区"
        tooltip="数据使用端按园区展示设备，每台设备只能挂载到一个园区"
        rules={[{ required: true, message: '请选择园区' }]}
      >
        <Select
          placeholder="选择园区"
          showSearch={{ optionFilterProp: 'label' }}
          loading={sites.isFetching}
          options={(sites.data ?? []).map((s) => ({
            value: s.id,
            label: s.status === 'active' ? s.name : `${s.name} (${SITE_STATUS[s.status]?.label})`,
          }))}
        />
      </Form.Item>
      <BasicFields isVideo={isVideo} requireDeviceType />
    </FormDrawer>
  )
}

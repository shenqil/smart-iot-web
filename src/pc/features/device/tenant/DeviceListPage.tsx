import { DeleteOutlined, PlusOutlined, SettingOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Space } from 'antd'
import type { Key } from 'react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DEVICE_STATUS, enumOptions } from '@/components/StatusTag'
import { type PageColumn, PageTable } from '@/components/table/PageTable'
import { useDeviceTypes } from '@/features/dict/api'
import { tenantSitesAllQuery } from '@/features/site/tenant/api'
import { useCompanyId } from '@/hooks/session'
import { affectedText, confirmAction } from '@/lib/confirm'
import { invalidateTenant } from '@/lib/tenant'
import { type DeviceRow, deviceColumns } from '../columns'
import { tenantDeviceApi, tenantDeviceKeys } from './api'
import { DeviceCreateDrawer } from './DeviceCreateDrawer'

export const DEVICE_DELETE_TIP =
  '将永久删除设备并解除园区挂载，在线设备会被断开；设备的告警与操作记录保留。此操作不可恢复。'

/** 企业设备列表 (FRONTEND_DESIGN §4.3)：本企业已授权的设备；删除即永久删除，不会回到公海 */
export default function DeviceListPage() {
  const cid = useCompanyId()
  const api = tenantDeviceApi(cid)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const types = useDeviceTypes()
  const sites = useQuery(tenantSitesAllQuery(cid))
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const configPath = (sn: string) => `/tenant/${cid}/devices/${encodeURIComponent(sn)}`

  // 概览页"登记设备"快捷入口：?create=1
  useEffect(() => {
    if (params.get('create') !== '1') return
    setCreating(true)
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('create')
        return p
      },
      { replace: true },
    )
  }, [params, setParams])

  const remove = (sns: Key[], clear?: () => void) =>
    confirmAction({
      title: `删除 ${sns.length} 台设备？`,
      content: DEVICE_DELETE_TIP,
      okText: '删除',
      onOk: () => api.remove(sns.map(String)),
      successText: affectedText('删除'),
      onDone: () => {
        clear?.()
        invalidateTenant(qc, cid, 'devices', 'sites', 'company')
      },
    })

  const columns: PageColumn<DeviceRow>[] = [
    ...deviceColumns(types.nameOf, `/tenant/${cid}/devices`),
    {
      title: '操作',
      width: 150,
      fixed: 'right',
      render: (_, r) => (
        <Space size={0}>
          <Button type="link" size="small" icon={<SettingOutlined />} onClick={() => navigate(configPath(r.deviceSn))}>
            配置
          </Button>
          <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => remove([r.deviceSn])}>
            删除
          </Button>
        </Space>
      ),
    },
  ]

  const siteFilter = params.get('siteId')
  const parsedSiteId = siteFilter ? Number(siteFilter) : Number.NaN
  const defaultSiteId =
    Number.isInteger(parsedSiteId) && parsedSiteId > 0 && (!sites.data || sites.data.some((s) => s.id === parsedSiteId))
      ? parsedSiteId
      : undefined

  return (
    <>
      <PageTable<DeviceRow>
        queryKey={tenantDeviceKeys.list(cid)}
        fetcher={api.list}
        columns={columns}
        rowKey="deviceSn"
        keywordPlaceholder="SN / 名称 / SIM / MAC"
        defaultSort="-createdAt"
        filters={[
          {
            name: 'siteId',
            type: 'number',
            placeholder: '园区',
            options: (sites.data ?? []).map((s) => ({ value: s.id, label: s.name })),
            width: 160,
          },
          { name: 'deviceTypeId', type: 'number', placeholder: '设备类型', options: types.options, width: 150 },
          { name: 'status', placeholder: '状态', options: enumOptions(DEVICE_STATUS), width: 100 },
        ]}
        toolbar={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            登记设备
          </Button>
        }
        batchActions={(keys, _r, clear) => (
          <Button danger size="small" onClick={() => remove(keys, clear)}>
            批量删除
          </Button>
        )}
      />
      <DeviceCreateDrawer
        open={creating}
        defaultSiteId={defaultSiteId}
        onClose={() => setCreating(false)}
        onSaved={(sn) => navigate(configPath(sn))}
      />
    </>
  )
}

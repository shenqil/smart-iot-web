import { LinkOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button } from 'antd'
import type { Key } from 'react'
import { useState } from 'react'
import { Link } from 'react-router'
import { notify } from '@/app/notify'
import { EnumTag, SITE_STATUS } from '@/components/StatusTag'
import { type PageColumn, PageTable } from '@/components/table/PageTable'
import { RelationModal } from '@/components/table/RelationModal'
import { useCompanyId } from '@/hooks/session'
import { joinAddress } from '@/lib/address'
import { confirmAction } from '@/lib/confirm'
import { invalidateTenant } from '@/lib/tenant'
import { fmtDateTime } from '@/lib/time'
import {
  type AvailableSite,
  MAX_DEVICE_SITES,
  type MountedSite,
  nextSiteIds,
  tenantDeviceApi,
  tenantDeviceKeys,
} from './api'

/**
 * 设备配置 · 挂载园区 (企业端)：只含本企业园区，每台设备最多挂载 1 个园区。
 * 挂载/更换直接提交目标单园区；解除挂载前先取当前全集再移除，兼容历史多挂载数据
 */
export function DeviceSitesTab({ deviceSn, mountedCount = 0 }: { deviceSn: string; mountedCount?: number }) {
  const cid = useCompanyId()
  const api = tenantDeviceApi(cid)
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const replacing = mountedCount > 0
  const refresh = () => invalidateTenant(qc, cid, 'devices', 'sites', 'company')

  const unmount = (ids: Key[], clear?: () => void) =>
    confirmAction({
      title: `从 ${ids.length} 个园区解除挂载？`,
      content: '设备仍属于本企业；不再挂载任何园区时，数据使用端将看不到该设备。',
      okText: '解除挂载',
      onOk: async () => {
        const next = nextSiteIds(await api.mountedSiteIds(deviceSn), [], ids as number[])
        return api.setSites(deviceSn, next)
      },
      successText: (r) => `已解除 ${(r as { removed: number }).removed} 个园区的挂载`,
      onDone: () => {
        clear?.()
        refresh()
      },
    })

  const columns: PageColumn<MountedSite>[] = [
    {
      title: '园区',
      dataIndex: 'name',
      sortField: 'name',
      render: (v, r) => <Link to={`/tenant/${cid}/sites/${r.id}`}>{v}</Link>,
    },
    { title: '状态', dataIndex: 'status', width: 90, render: (v) => <EnumTag value={v} defs={SITE_STATUS} /> },
    { title: '地址', render: (_, r) => joinAddress(r) || '—' },
    { title: '挂载时间', dataIndex: 'mountedAt', width: 160, render: fmtDateTime },
    {
      title: '操作',
      width: 100,
      render: (_, r) => (
        <Button type="link" size="small" danger onClick={() => unmount([r.id])}>
          解除挂载
        </Button>
      ),
    },
  ]

  return (
    <>
      <PageTable<MountedSite>
        bare
        prefix="s_"
        queryKey={tenantDeviceKeys.sites(cid, deviceSn)}
        fetcher={(q) => api.sites(deviceSn, q)}
        columns={columns}
        rowKey="id"
        keywordPlaceholder="园区名称"
        toolbar={
          <Button type="primary" icon={<LinkOutlined />} onClick={() => setAdding(true)}>
            {replacing ? '更换园区' : '挂载到园区'}
          </Button>
        }
        batchActions={(keys, _r, clear) => (
          <Button danger size="small" onClick={() => unmount(keys, clear)}>
            批量解除
          </Button>
        )}
      />
      <RelationModal<AvailableSite>
        open={adding}
        title={replacing ? '更换挂载园区' : '挂载到园区'}
        notice={
          replacing ? (
            <Alert
              type="info"
              showIcon
              title="每台设备仅可挂载 1 个园区，确认后将自动解除当前园区的挂载并切换到新园区。"
            />
          ) : undefined
        }
        queryKey={tenantDeviceKeys.sites(cid, deviceSn)}
        fetchAvailable={(q) => api.availableSites(deviceSn, q)}
        rowKey={(r) => r.id}
        keywordPlaceholder="搜索园区名称"
        label={(r) => r.name}
        max={MAX_DEVICE_SITES}
        columns={[
          { title: '园区', dataIndex: 'name' },
          { title: '状态', dataIndex: 'status', render: (v) => <EnumTag value={v} defs={SITE_STATUS} /> },
          { title: '地址', render: (_, r) => joinAddress(r) || '—' },
        ]}
        okText={replacing ? '更换' : '挂载'}
        onConfirm={async (items) => {
          const siteId = items[0]?.key as number | undefined
          if (siteId == null) return
          const r = await api.setSites(deviceSn, [siteId])
          notify.success(r.removed > 0 ? '已更换挂载园区' : `已挂载到 ${r.added} 个园区`)
          refresh()
        }}
        onClose={() => setAdding(false)}
      />
    </>
  )
}

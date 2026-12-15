import { useQuery } from '@tanstack/react-query'
import { Form, Modal, Select } from 'antd'
import { useEffect, useState } from 'react'
import { notify } from '@/app/notify'
import { handleGlobalError } from '@/app/queryClient'
import { adminDeviceApi } from './api'

/** 批量将公海设备分配给一家企业 */
export function BatchAuthorizeModal({
  deviceSns,
  onClose,
  onDone,
}: {
  deviceSns: string[] | null
  onClose: () => void
  onDone: () => void
}) {
  const [form] = Form.useForm<{ companyId: number }>()
  const [keyword, setKeyword] = useState('')
  const [saving, setSaving] = useState(false)
  const open = Boolean(deviceSns?.length)
  useEffect(() => {
    if (open) form.resetFields()
  }, [open, form])

  const { data, isFetching } = useQuery({
    queryKey: ['admin', 0, 'companies', 'search', keyword],
    queryFn: () => adminDeviceApi.searchCompanies(keyword),
    enabled: open,
  })

  const submit = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      const r = await adminDeviceApi.claimToCompany(v.companyId, deviceSns ?? [])
      notify.success(`已将 ${r.affected} 台公海设备分配给企业`)
      onDone()
      onClose()
    } catch (e) {
      handleGlobalError(e)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`分配企业 (${deviceSns?.length ?? 0} 台设备)`}
      okText="确定"
      confirmLoading={saving}
      onOk={submit}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" className="mt-4">
        <Form.Item
          name="companyId"
          label="目标企业"
          rules={[{ required: true, message: '请选择企业' }]}
          extra="仅公海设备可被分配；分配后需企业管理员挂载到园区，数据使用端才可见。"
        >
          <Select
            showSearch
            filterOption={false}
            onSearch={setKeyword}
            loading={isFetching}
            placeholder="搜索企业名称"
            options={(data?.records ?? []).map((c) => ({
              value: c.id,
              label: `${c.name}${c.status !== 'active' ? ' (已停用)' : ''}`,
            }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

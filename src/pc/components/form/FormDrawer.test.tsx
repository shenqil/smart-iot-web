import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form, Input } from 'antd'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { FormDrawer } from './FormDrawer'

const mockHandleGlobalError = vi.fn()

vi.mock('@/app/queryClient', () => ({
  handleGlobalError: (...args: unknown[]) => mockHandleGlobalError(...args),
}))

vi.mock('@/app/notify', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    modal: vi.fn(),
  },
}))

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FormDrawer 409 冲突错误处理', () => {
  it('仅对 409 DUPLICATE 标记 conflictField 字段错误', async () => {
    const err = new ApiError(409, 'DUPLICATE', '用户名已存在')
    render(
      <FormDrawer<{ username: string }>
        open
        title="编辑用户"
        initialValues={{ username: 'admin' }}
        conflictField="username"
        onClose={vi.fn()}
        onSubmit={() => Promise.reject(err)}
      >
        <Form.Item name="username" label="用户名">
          <Input />
        </Form.Item>
      </FormDrawer>,
    )

    fireEvent.click(screen.getByRole('button', { name: '保 存' }))

    await waitFor(() => expect(mockHandleGlobalError).toHaveBeenCalledWith(err))
    expect(await screen.findByText('用户名已存在')).toBeInTheDocument()
  })

  it('409 LAST_ADMIN 不应把错误误标到 username 字段', async () => {
    const err = new ApiError(409, 'LAST_ADMIN', '系统至少保留一位启用中的平台管理员')
    render(
      <FormDrawer<{ username: string }>
        open
        title="编辑用户"
        initialValues={{ username: 'admin' }}
        conflictField="username"
        onClose={vi.fn()}
        onSubmit={() => Promise.reject(err)}
      >
        <Form.Item name="username" label="用户名">
          <Input />
        </Form.Item>
      </FormDrawer>,
    )

    fireEvent.click(screen.getByRole('button', { name: '保 存' }))

    await waitFor(() => expect(mockHandleGlobalError).toHaveBeenCalledWith(err))
    expect(screen.queryByText('系统至少保留一位启用中的平台管理员')).not.toBeInTheDocument()
  })
})

describe('FormDrawer 422 字段映射', () => {
  it('按 fieldMap 将后端数组字段错误回填到对应标量表单项', async () => {
    const err = new ApiError(422, 'VALIDATION_ERROR', '参数校验失败', [
      { location: 'body.siteIds[0]', message: '园区不存在' },
    ])
    render(
      <FormDrawer<{ siteId: string }>
        open
        title="登记设备"
        initialValues={{ siteId: '1' }}
        fieldMap={{ siteIds: 'siteId' }}
        onClose={vi.fn()}
        onSubmit={() => Promise.reject(err)}
      >
        <Form.Item name="siteId" label="挂载园区">
          <Input />
        </Form.Item>
      </FormDrawer>,
    )

    fireEvent.click(screen.getByRole('button', { name: '保 存' }))

    expect(await screen.findByText('园区不存在')).toBeInTheDocument()
  })

  it('忽略 Object.prototype 上的同名属性，仅映射 fieldMap 自有键', async () => {
    const err = new ApiError(422, 'VALIDATION_ERROR', '参数校验失败', [
      { location: 'body.toString', message: '格式错误' },
    ])
    render(
      <FormDrawer<{ toString: string }>
        open
        title="登记设备"
        initialValues={{ toString: 'abc' }}
        fieldMap={{ siteIds: 'siteId' }}
        onClose={vi.fn()}
        onSubmit={() => Promise.reject(err)}
      >
        <Form.Item name="toString" label="测试字段">
          <Input />
        </Form.Item>
      </FormDrawer>,
    )

    fireEvent.click(screen.getByRole('button', { name: '保 存' }))

    expect(await screen.findByText('格式错误')).toBeInTheDocument()
  })
})

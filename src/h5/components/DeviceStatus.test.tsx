import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DeviceStatus } from './DeviceStatus'

afterEach(cleanup)

describe('设备在线状态标签', () => {
  it('未知、离线、在线、故障各展示对应标签', () => {
    const { rerender } = render(<DeviceStatus online={undefined} />)
    expect(screen.getByRole('status', { name: '未知' })).toHaveClass('offline')

    rerender(<DeviceStatus online={false} />)
    expect(screen.getByRole('status', { name: '离线' })).toHaveClass('offline')

    rerender(<DeviceStatus online />)
    expect(screen.getByRole('status', { name: '在线' })).toHaveClass('online')

    rerender(<DeviceStatus online={false} onlineState="fault" />)
    expect(screen.getByRole('status', { name: '故障' })).toHaveClass('severe')
  })
})

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DeviceStatus } from './DeviceStatus'

afterEach(cleanup)

describe('设备在线图标', () => {
  it('未知不是离线', () => {
    render(<DeviceStatus online={undefined} />)
    const status = screen.getByRole('img', { name: '状态未知' })
    expect(status).toHaveClass('is-unknown')
    expect(status).not.toHaveClass('is-on')
    expect(status.innerHTML).not.toContain('m9 9 6 6')
  })

  it('离线带斜线，在线是实心', () => {
    const { rerender } = render(<DeviceStatus online={false} />)
    expect(screen.getByRole('img', { name: '离线' }).innerHTML).toContain('m9 9 6 6')
    rerender(<DeviceStatus online />)
    expect(screen.getByRole('img', { name: '在线' })).toHaveClass('is-on')
  })
})

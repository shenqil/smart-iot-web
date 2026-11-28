import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { DeviceMeta, deviceUseLabel } from './DeviceMeta'

afterEach(cleanup)

describe('设备摘要', () => {
  it('启停、告警和操作记录在每个页签都能看到', () => {
    render(
      <MemoryRouter>
        <DeviceMeta
          siteName="东区"
          deviceSn="SN1"
          status="fault"
          favorite={false}
          onFavorite={() => {}}
          detailTo="/detail"
          alarmsTo="/alarms?deviceId=1"
          recordsTo="/operations?deviceId=1"
        />
      </MemoryRouter>,
    )
    expect(deviceUseLabel('inactive')).toBe('停用')
    expect(screen.getByText('东区 · SN SN1 · 故障')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '告警' })).toHaveAttribute('href', '/alarms?deviceId=1')
    expect(screen.getByRole('link', { name: '记录' })).toHaveAttribute('href', '/operations?deviceId=1')
  })
})

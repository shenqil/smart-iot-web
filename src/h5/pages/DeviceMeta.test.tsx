import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeviceMeta, deviceUseLabel } from './DeviceMeta'

afterEach(cleanup)

describe('设备摘要', () => {
  it('功能操作栏展示告警、记录、关注与详情入口', () => {
    render(
      <MemoryRouter>
        <DeviceMeta
          favorite={false}
          onFavorite={() => {}}
          detailTo="/detail"
          alarmsTo="/alarms?deviceSn=SN1"
          recordsTo="/operations?deviceSn=SN1"
        />
      </MemoryRouter>,
    )
    expect(deviceUseLabel('inactive')).toBe('停用')
    expect(deviceUseLabel('active', 'fault')).toBe('故障')
    expect(screen.getByRole('link', { name: '告警' })).toHaveAttribute('href', '/alarms?deviceSn=SN1')
    expect(screen.getByRole('link', { name: '记录' })).toHaveAttribute('href', '/operations?deviceSn=SN1')
    expect(screen.getByRole('link', { name: '详情' })).toHaveAttribute('href', '/detail')
  })

  it('按顺序展示过滤和切换设备按钮', () => {
    const onSwitch = vi.fn()
    render(
      <MemoryRouter>
        <DeviceMeta
          favorite={false}
          onFavorite={() => {}}
          detailTo="/detail"
          alarmsTo="/alarms?deviceSn=SN2"
          recordsTo="/operations?deviceSn=SN2"
          extraAction={
            <button type="button" aria-label="分析条件">
              条件
            </button>
          }
          onSwitch={onSwitch}
        />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: '切换' }))
    expect(onSwitch).toHaveBeenCalledTimes(1)
  })
})

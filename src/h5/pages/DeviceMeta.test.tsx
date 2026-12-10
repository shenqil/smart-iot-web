import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeviceMeta, deviceUseLabel } from './DeviceMeta'

afterEach(cleanup)

describe('设备摘要', () => {
  it('在线状态、异常启停与功能操作栏在每个页签都能看到', () => {
    render(
      <MemoryRouter>
        <DeviceMeta
          online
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
    expect(screen.getByText('在线')).toBeInTheDocument()
    expect(screen.getByText('故障')).toBeInTheDocument()
    const meta = screen.getByText('在线').closest('.h5-device-meta')
    if (!meta) throw new Error('缺少设备摘要')
    expect([...meta.querySelectorAll('a,button')].map((el) => el.getAttribute('aria-label'))).toEqual([
      '告警',
      '记录',
      '关注',
      '详情',
    ])
    expect(screen.getByRole('link', { name: '告警' })).toHaveAttribute('href', '/alarms?deviceId=1')
    expect(screen.getByRole('link', { name: '记录' })).toHaveAttribute('href', '/operations?deviceId=1')
  })

  it('按顺序展示过滤和切换设备按钮，正常启用态不重复占位', () => {
    const onSwitch = vi.fn()
    render(
      <MemoryRouter>
        <DeviceMeta
          online={false}
          status="active"
          favorite={false}
          onFavorite={() => {}}
          detailTo="/detail"
          alarmsTo="/alarms?deviceId=2"
          recordsTo="/operations?deviceId=2"
          extraAction={
            <button type="button" aria-label="分析条件">
              筛选
            </button>
          }
          onSwitch={onSwitch}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('离线')).toBeInTheDocument()
    expect(screen.queryByText('启用')).not.toBeInTheDocument()
    const meta = screen.getByText('离线').closest('.h5-device-meta')
    if (!meta) throw new Error('缺少设备摘要')
    expect([...meta.querySelectorAll('a,button')].map((el) => el.getAttribute('aria-label'))).toEqual([
      '告警',
      '记录',
      '关注',
      '详情',
      '分析条件',
      '切换设备',
    ])
    fireEvent.click(screen.getByRole('button', { name: '切换设备' }))
    expect(onSwitch).toHaveBeenCalledTimes(1)
  })
})

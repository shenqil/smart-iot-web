import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshToken } from '@/api/auth'
import { clearMiniProgramEmbed, markMiniProgramEmbed } from '@/shared/miniprogram'
import { TOKEN_TTL_MS, useSession } from '@/stores/session'
import { ROTATE_INTERVAL_MS, SessionWatcher } from './SessionWatcher'

vi.mock('@/api/auth', () => ({
  refreshToken: vi.fn(),
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
  localStorage.clear()
  clearMiniProgramEmbed()
  useSession.getState().clear()
  vi.mocked(refreshToken)
    .mockReset()
    .mockImplementation(async () => {
      const now = Date.now()
      const nextExp = new Date(now + TOKEN_TTL_MS).toISOString()
      useSession.getState().updateToken('refreshed-token', nextExp, now)
      return { token: 'refreshed-token', expiresAt: nextExp, clientType: 'web', tokenType: 'Bearer' }
    })
})

afterEach(() => {
  cleanup()
  clearMiniProgramEmbed()
  useSession.getState().clear()
  vi.useRealTimers()
})

describe('SessionWatcher 令牌 24h 轮换与小程序接管', () => {
  it('启动时令牌已满 24h 则立即换发新令牌', async () => {
    const now = Date.now()
    const issued = now - ROTATE_INTERVAL_MS - 1000
    useSession.getState().setSession('old-token', new Date(issued + TOKEN_TTL_MS).toISOString(), issued)

    render(<SessionWatcher />)
    await act(async () => {
      await Promise.resolve()
    })

    expect(refreshToken).toHaveBeenCalledTimes(1)
    expect(useSession.getState().token).toBe('refreshed-token')
  })

  it('启动时未满 24h 则按精准剩余时间定时换发', async () => {
    const now = Date.now()
    const elapsed = 20 * 60 * 60 * 1000 // 已用 20 小时，剩余 4 小时
    const issued = now - elapsed
    useSession.getState().setSession('fresh-token', new Date(issued + TOKEN_TTL_MS).toISOString(), issued)

    render(<SessionWatcher />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(refreshToken).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60 * 60 * 1000 - 1000)
    })
    expect(refreshToken).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(refreshToken).toHaveBeenCalledTimes(1)
    expect(useSession.getState().token).toBe('refreshed-token')
  })

  it('小程序内嵌模式下不自动换发，但支持通过桥接注入新令牌', async () => {
    markMiniProgramEmbed()
    const now = Date.now()
    const issued = now - ROTATE_INTERVAL_MS - 5000
    useSession.getState().setSession('mp-token-1', new Date(issued + TOKEN_TTL_MS).toISOString(), issued)

    render(<SessionWatcher />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(refreshToken).not.toHaveBeenCalled()

    // 方式 1：小程序调用 window.__SIOT_HANDOFF__.setToken
    act(() => {
      window.__SIOT_HANDOFF__?.setToken('mp-token-2', '2026-12-22T12:00:00Z')
    })
    expect(useSession.getState().token).toBe('mp-token-2')

    // 方式 2：postMessage 推送
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'SIOT_SET_TOKEN', token: 'mp-token-3', expiresAt: '2026-12-23T12:00:00Z' },
        }),
      )
    })
    expect(useSession.getState().token).toBe('mp-token-3')
    expect(refreshToken).not.toHaveBeenCalled()
  })

  it('已过期的令牌不触发自动续期', async () => {
    const now = Date.now()
    const issued = now - TOKEN_TTL_MS - 60_000
    useSession.getState().setSession('expired-token', new Date(issued + TOKEN_TTL_MS).toISOString(), issued)

    render(<SessionWatcher />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(refreshToken).not.toHaveBeenCalled()
  })
})

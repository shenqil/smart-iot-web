import { afterEach, describe, expect, it } from 'vitest'
import { clearMiniProgramEmbed, isMiniProgram } from '@/shared/miniprogram'
import { useSession } from '@/shared/stores/session'
import { h5HandoffLoader, resolveHandoffPath } from './handoff'

afterEach(() => {
  clearMiniProgramEmbed()
  useSession.getState().clear()
  delete window.__wxjs_environment
  window.history.replaceState(null, '', '/')
})

describe('H5 小程序 handoff 路径解析', () => {
  it('支持二级业务页与详情参数透传', () => {
    expect(resolveHandoffPath(12, new URLSearchParams('target=devices&deviceSn=SN088&mode=favorites'))).toBe(
      '/h5/12/devices?deviceSn=SN088&mode=favorites',
    )
    expect(resolveHandoffPath(12, new URLSearchParams('target=sites&siteId=5'))).toBe('/h5/12/sites/5')
    expect(resolveHandoffPath(12, new URLSearchParams('target=alarms&alarmId=9'))).toBe('/h5/12/alarms/9')
    expect(resolveHandoffPath(12, new URLSearchParams('target=profile'))).toBe('/h5/12/profile')
    expect(resolveHandoffPath(12, new URLSearchParams('target=company-info'))).toBe('/h5/12/company-info')
  })

  it('禁止通过 handoff 直达修改密码页，非法目标回退默认页', () => {
    expect(resolveHandoffPath(12, new URLSearchParams('target=password'))).toBe('/h5/12/home')
    expect(resolveHandoffPath(12, new URLSearchParams('target=unknown'))).toBe('/h5/12/home')
    expect(isMiniProgram()).toBe(false)
  })

  it('非小程序容器访问 handoff 链接时直接拒绝，不覆盖已有登录会话', async () => {
    const expiresAt = new Date(Date.now() + 60_000).toISOString()
    useSession.getState().setSession('existing-token', expiresAt)
    window.history.replaceState(
      null,
      '',
      `/h5/handoff?target=home#token=attacker-token&expiresAt=${encodeURIComponent(expiresAt)}`,
    )

    let caught: unknown
    try {
      await h5HandoffLoader({
        request: new Request('https://agent.iotysxx.com/h5/handoff?target=home'),
      } as Parameters<typeof h5HandoffLoader>[0])
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(Response)
    expect((caught as Response).status).toBe(403)
    expect(useSession.getState().token).toBe('existing-token')
    expect(isMiniProgram()).toBe(false)
    expect(window.location.hash).toBe('')
  })
})

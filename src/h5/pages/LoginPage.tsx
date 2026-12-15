import { login, meQuery, myCompaniesQuery } from '@shared/api/auth'
import { queryClient } from '@shared/queryClient'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { errorText } from '@/api/errors'
import { isPathAllowed } from '@/lib/portal'
import { isMiniProgram } from '@/shared/miniprogram'
import { Icon, mobileToast } from '../ui'

export default function MobileLoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const userRef = useRef<HTMLInputElement>(null)
  const pwdRef = useRef<HTMLInputElement>(null)
  const embedded = isMiniProgram()

  useEffect(() => {
    if (embedded) document.title = '智能物联网'
  }, [embedded])

  const syncAutofill = useCallback(() => {
    const u = userRef.current?.value ?? ''
    const p = pwdRef.current?.value ?? ''
    if (u && !username) setUsername(u)
    if (p && !password) setPassword(p)
    return { username: (username || u).trim(), password: password || p }
  }, [username, password])

  useEffect(() => {
    const timers = [120, 400].map((delay) => setTimeout(syncAutofill, delay))
    return () => {
      for (const t of timers) clearTimeout(t)
    }
  }, [syncAutofill])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (lock.current) return
    const synced = syncAutofill()
    if (!synced.username) {
      setError('请输入用户名')
      return
    }
    if (!synced.password) {
      setError('请输入密码')
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await login(synced.username, synced.password)
      const [me, companies] = await Promise.all([
        queryClient.ensureQueryData(meQuery),
        queryClient.ensureQueryData(myCompaniesQuery),
      ])
      const target = params.get('redirect')
      navigate(target?.startsWith('/h5/') && isPathAllowed(target, me, companies) ? target : '/h5', {
        replace: true,
      })
    } catch (err) {
      setError(errorText(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <div className="h5-app">
      <div className="lg-login-wrap">
        <div className="lg-brand">
          <span className="lg-brand-mark">
            <Icon name="leaf" size={30} />
          </span>
          <div>
            <div className="lg-brand-name">智能物联网</div>
            <span className="lg-brand-en">SMART IOT · CONNECTED LIFE</span>
          </div>
        </div>

        <h1 className="lg-login-h1">
          掌握每一份
          <br />
          生长
        </h1>
        <p className="lg-login-lede">登录智能物联网，随时查看园区与设备</p>

        <form className="lg-card" style={{ padding: '22px 20px', borderRadius: 28 }} onSubmit={(e) => void submit(e)}>
          {error && (
            <div className="lg-notice lg-notice-danger" role="alert">
              <Icon name="alert" size={17} />
              <span>{error}</span>
            </div>
          )}

          <div className="lg-field">
            <label htmlFor="username">用户名</label>
            <div className="lg-input-wrap">
              <span style={{ color: 'var(--lg-green)' }}>
                <Icon name="user" size={19} />
              </span>
              <input
                ref={userRef}
                id="username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              {username && (
                <button type="button" className="lg-search-clear" aria-label="清除内容" onClick={() => setUsername('')}>
                  <Icon name="close" size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="lg-field">
            <label htmlFor="password">密码</label>
            <div className="lg-input-wrap">
              <span style={{ color: 'var(--lg-green)' }}>
                <Icon name="lock" size={19} />
              </span>
              <input
                ref={pwdRef}
                id="password"
                name="password"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="lg-icon-btn"
                style={{ width: 34, height: 34, boxShadow: 'none', background: 'transparent', border: 0 }}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPwd((v) => !v)}
              >
                <Icon name={showPwd ? 'eyeOff' : 'eye'} size={19} />
              </button>
            </div>
          </div>

          <div
            className="lg-row"
            style={{ justifyContent: 'space-between', fontSize: 13, color: 'var(--lg-ink2)', marginBottom: 18 }}
          >
            <span>7 天免密保持登录</span>
            <button type="button" className="lg-sec-link" onClick={() => mobileToast.show('请联系企业管理员重置密码')}>
              忘记密码？
            </button>
          </div>

          <button type="submit" className="lg-btn lg-btn-primary" style={{ letterSpacing: '0.2em' }} disabled={busy}>
            {busy ? '登录中…' : '登录'}
          </button>
        </form>

        <div
          style={{
            marginTop: 'auto',
            textAlign: 'center',
            color: 'rgba(255,255,255,.8)',
            fontSize: 12,
            paddingTop: 28,
            textShadow: '0 1px 8px rgba(4,52,38,.36)',
          }}
        >
          智能物联网 · 农业园区数字化管理平台
        </div>
      </div>
    </div>
  )
}

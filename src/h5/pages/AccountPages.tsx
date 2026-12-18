import { formatUnprocessedCount, scopedUnprocessedCountQuery } from '@shared/api/alarm'
import { authKeys, logout } from '@shared/api/auth'
import { appDeviceSummaryQuery } from '@shared/api/device'
import { useDeviceTypes } from '@shared/api/dict'
import { appSitesQuery } from '@shared/api/site'
import { deviceGlyphKind, deviceMarkerIcon, deviceMarkerTitle, GeoMap, MapMarker } from '@shared/map'
import { resetCompanyCache } from '@shared/queryClient'
import { channelName, isVideoDeviceType } from '@shared/telemetry/lib/realtime'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api, unwrap } from '@/api/client'
import { useCompanyId, useCurrentCompany, useMe, useMyCompanies } from '@/hooks/session'
import { companyDenyReason, type MyCompany } from '@/lib/portal'
import { isValidLngLat } from '@/lib/tianditu'
import { dayjs, fmtDate, fmtDateTime } from '@/lib/time'
import { backToMiniProgram, isMiniProgram } from '@/shared/miniprogram'
import { useSession } from '@/stores/session'
import { appCompanyQuery, manageableCompanyQuery, mobileDeviceQuery } from '../api'
import { DeviceStatus } from '../components/DeviceStatus'
import { SitePreview } from '../components/SiteCard'
import { deviceTileStyle } from '../deviceCards'
import { preferenceKey, useMobilePreferences } from '../preferences'
import {
  Card,
  DetailList,
  mobileDialog as Dialog,
  Empty,
  Failure,
  Icon,
  Loading,
  Page,
  Sheet,
  StatusTag,
  showFailure,
  mobileToast as Toast,
} from '../ui'
import { deviceUseLabel } from './DeviceMeta'

export default function AccountPages() {
  const path = useLocation().pathname.split('/').at(-1)
  return path === 'profile' ? (
    <Profile />
  ) : path === 'password' ? (
    <Password />
  ) : path === 'company-info' ? (
    <CompanyInfo />
  ) : path === 'device-info' ? (
    <DeviceInfo />
  ) : (
    <Me />
  )
}

function roleLabel(role: MyCompany['role'] | undefined) {
  return role === 'admin' ? '管理员' : '成员'
}

function Me() {
  const cid = useCompanyId()
  const me = useMe()
  const company = useCurrentCompany()
  const companies = useMyCompanies()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [switching, setSwitching] = useState(false)
  const embedded = isMiniProgram()
  const entry = useMobilePreferences((s) => s.entries[preferenceKey(me.id, cid)])
  const summary = useQuery(appDeviceSummaryQuery(cid))
  const alarmCount = useQuery(scopedUnprocessedCountQuery(cid, {}))
  const base = `/h5/${cid}`
  const ordered = [...companies].sort((a, b) => Number(b.companyId === cid) - Number(a.companyId === cid))
  const canSwitch = companies.some((c) => c.accessible && c.companyId !== cid)

  const choose = async (companyId: number) => {
    if (companyId === cid) return
    setSwitching(false)
    await navigate(`/h5/${companyId}/home`, { replace: true })
    resetCompanyCache('app', companyId)
  }

  return (
    <Page header={false} title="我的">
      <h1 className="lg-page-title">我的</h1>
      <p className="lg-page-sub">账号与企业设置</p>

      <Card>
        <div className="lg-row">
          <span className="lg-avatar">
            {me.avatar ? <img src={me.avatar} alt="" /> : (me.nickname || me.username).slice(0, 1).toUpperCase()}
          </span>
          <div className="lg-grow">
            <div className="lg-row" style={{ gap: 8 }}>
              <span className="lg-ellipsis" style={{ fontSize: 18, fontWeight: 850 }}>
                {me.nickname || me.username}
              </span>
              {company && <StatusTag tone="success">{roleLabel(company.role)}</StatusTag>}
            </div>
            <div className="lg-list-sub lg-ellipsis">{company?.name ?? '尚未加入企业'}</div>
          </div>
          <Link className="lg-sec-link" to={`${base}/profile`}>
            编辑资料
            <Icon name="chevR" size={15} />
          </Link>
        </div>

        <div className="lg-stat-blocks" style={{ marginTop: 16 }}>
          <Link to={`${base}/sites`} className="lg-stat-block lg-press" style={{ textAlign: 'center', padding: 10 }}>
            <div className="lg-stat-num" style={{ fontSize: 22 }}>
              {summary.data?.siteCount ?? '—'}
            </div>
            <div className="lg-stat-lab">园区</div>
          </Link>
          <Link
            to={`${base}/device-list`}
            className="lg-stat-block lg-press"
            style={{ textAlign: 'center', padding: 10 }}
          >
            <div className="lg-stat-num" style={{ fontSize: 22 }}>
              {summary.data?.deviceCount ?? '—'}
            </div>
            <div className="lg-stat-lab">设备</div>
          </Link>
          <Link
            to={`${base}/alarm-list?processed=false`}
            className="lg-stat-block lg-press"
            style={{ textAlign: 'center', padding: 10 }}
          >
            <div className="lg-stat-num" style={{ fontSize: 22 }}>
              {alarmCount.data ? formatUnprocessedCount(alarmCount.data) : '—'}
            </div>
            <div className="lg-stat-lab">待处理告警</div>
          </Link>
        </div>
      </Card>

      <Card className="lg-card-tight">
        <Link className="lg-list-row" to={`${base}/devices?mode=favorites`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#fb7185,#e11d48)' }}>
            <Icon name="heart" size={18} />
          </span>
          <span className="lg-grow lg-list-name">我的关注</span>
          <span className="lg-muted">{entry?.favorites.length ?? 0}</span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
        <div className="lg-divider" />
        <Link className="lg-list-row" to={`${base}/devices?mode=recent`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#38bdf8,#0284c7)' }}>
            <Icon name="history" size={18} />
          </span>
          <span className="lg-grow lg-list-name">最近访问</span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
        <div className="lg-divider" />
        <Link className="lg-list-row" to={`${base}/operations`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#a78bfa,#7c3aed)' }}>
            <Icon name="record" size={18} />
          </span>
          <span className="lg-grow lg-list-name">操作记录</span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
        <div className="lg-divider" />
        <Link className="lg-list-row" to={`${base}/alarm-list`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#fb923c,#ea580c)' }}>
            <Icon name="alarms" size={18} />
          </span>
          <span className="lg-grow lg-list-name">告警记录</span>
          {alarmCount.data && alarmCount.data.count > 0 && (
            <span className="lg-tag danger">{formatUnprocessedCount(alarmCount.data)} 待处理</span>
          )}
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
      </Card>

      <Card className="lg-card-tight">
        <Link className="lg-list-row" to={`${base}/company-info`}>
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#34d399,#059669)' }}>
            <Icon name="building" size={18} />
          </span>
          <span className="lg-grow lg-list-name">企业资料</span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </Link>
        <div className="lg-divider" />
        <button
          type="button"
          className="lg-list-row"
          onClick={() => {
            setSwitching(true)
            void qc.invalidateQueries({ queryKey: authKeys.companies })
          }}
        >
          <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#2dd4bf,#0d9488)' }}>
            <Icon name="switch" size={18} />
          </span>
          <span className="lg-grow lg-list-name">切换企业</span>
          <span className="lg-muted lg-ellipsis" style={{ maxWidth: 140 }}>
            {company?.name ?? '—'}
          </span>
          <span className="lg-chev">
            <Icon name="chevR" size={16} />
          </span>
        </button>
        {!embedded && (
          <>
            <div className="lg-divider" />
            <Link className="lg-list-row" to={`${base}/password`}>
              <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#fbbf24,#d97706)' }}>
                <Icon name="lock" size={18} />
              </span>
              <span className="lg-grow lg-list-name">修改密码</span>
              <span className="lg-chev">
                <Icon name="chevR" size={16} />
              </span>
            </Link>
          </>
        )}
      </Card>

      {!embedded && (
        <button
          type="button"
          className="lg-btn lg-btn-danger"
          onClick={async () => {
            if (await Dialog.confirm({ title: '退出登录', content: '确认退出当前账号？', danger: true })) {
              await logout()
            }
          }}
        >
          <Icon name="logout" size={18} />
          退出登录
        </button>
      )}

      <Sheet title="切换企业" visible={switching} close={() => setSwitching(false)}>
        {ordered.map((c) => {
          const current = c.companyId === cid
          const reason = current ? null : companyDenyReason('app', c)
          return (
            <button
              key={c.companyId}
              type="button"
              className={`lg-pick-row${current ? ' sel' : ''}`}
              aria-current={current ? 'true' : undefined}
              disabled={Boolean(reason)}
              onClick={() => void choose(c.companyId)}
            >
              <span className="lg-tile lg-tile-sm" style={{ background: 'linear-gradient(150deg,#34d399,#0b7a58)' }}>
                <Icon name="building" size={18} />
              </span>
              <span className="lg-grow">
                <span className="lg-list-name lg-ellipsis">{c.name}</span>
                <span className="lg-list-sub">
                  {roleLabel(c.role)}
                  {c.joinedAt ? ` · ${fmtDate(c.joinedAt)} 加入` : ''}
                </span>
              </span>
              {current ? (
                <span style={{ color: 'var(--lg-green)' }}>
                  <Icon name="check" size={18} />
                </span>
              ) : (
                <span className="lg-muted">{reason ?? '进入'}</span>
              )}
            </button>
          )
        })}
        {!canSwitch && <p className="lg-hint">当前账号没有其他可进入的企业</p>}
      </Sheet>
    </Page>
  )
}

function Profile() {
  const me = useMe()
  const qc = useQueryClient()
  const [avatar, setAvatar] = useState(me.avatar || '')
  const [nickname, setNickname] = useState(me.nickname || '')
  const [phone, setPhone] = useState(me.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const lock = useRef(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
    }
  }, [])

  const upload = async (file: File) => {
    if (abort.current || lock.current) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      Toast.show('仅支持 JPG、PNG、WebP 图片')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      Toast.show('头像不能超过 5 MB')
      return
    }
    const ctrl = new AbortController()
    abort.current = ctrl
    setProgress(0)
    try {
      const policy = await unwrap(
        api.POST('/api/v1/common/oss/upload-policy', {
          body: { scene: 'avatar', contentType: file.type as 'image/jpeg', size: file.size },
          signal: ctrl.signal,
        }),
      )
      const body = new FormData()
      for (const [k, v] of Object.entries(policy.fields)) body.append(k, v)
      body.append('file', file)
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        const cancel = () => xhr.abort()
        ctrl.signal.addEventListener('abort', cancel, { once: true })
        xhr.upload.onprogress = (e) => {
          if (alive.current && e.lengthComputable) setProgress((e.loaded / e.total) * 100)
        }
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`上传失败 (${xhr.status})`))
        xhr.onerror = () => reject(new Error('上传失败，请检查网络及 OSS 跨域配置'))
        xhr.onabort = () => reject(new DOMException('已取消', 'AbortError'))
        xhr.onloadend = () => ctrl.signal.removeEventListener('abort', cancel)
        xhr.open('POST', policy.host)
        if (ctrl.signal.aborted) {
          reject(new DOMException('已取消', 'AbortError'))
          return
        }
        xhr.send(body)
      })
      if (alive.current && !ctrl.signal.aborted) setAvatar(policy.url)
    } catch (e) {
      if (!ctrl.signal.aborted) showFailure(e)
    } finally {
      abort.current = null
      if (alive.current) setProgress(null)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (lock.current || abort.current) return
    if (nickname.length > 50) {
      Toast.show('昵称最多 50 个字符')
      return
    }
    if (phone && !/^\+?[0-9-]{5,20}$/.test(phone)) {
      Toast.show('手机号格式不正确')
      return
    }
    lock.current = true
    const requestToken = useSession.getState().token
    setBusy(true)
    try {
      const user = await unwrap(api.PUT('/api/v1/auth/me', { body: { nickname, phone, avatar } }))
      if (useSession.getState().token !== requestToken) return
      qc.setQueryData(authKeys.me, user)
      Toast.show('资料已保存')
    } catch (err) {
      showFailure(err)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }

  return (
    <Page title="个人资料">
      <Card>
        <div className="lg-row" style={{ marginBottom: 14 }}>
          <span className="lg-avatar" style={{ width: 64, height: 64 }}>
            {avatar ? <img src={avatar} alt="" /> : (me.nickname || me.username).slice(0, 1).toUpperCase()}
          </span>
          <div className="lg-grow">
            <div className="lg-row" style={{ gap: 8 }}>
              <label className="lg-btn lg-btn-ghost lg-btn-sm" style={{ cursor: 'pointer' }}>
                更换头像
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  disabled={busy || progress !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void upload(file)
                  }}
                />
              </label>
              {avatar && (
                <button
                  type="button"
                  className="lg-sec-link"
                  disabled={busy || progress !== null}
                  onClick={() => setAvatar('')}
                >
                  移除
                </button>
              )}
            </div>
            <div className="lg-muted" style={{ marginTop: 6 }}>
              支持 JPG / PNG / WebP，最多 5 MB
            </div>
          </div>
        </div>

        {progress !== null && (
          <div style={{ marginBottom: 14 }}>
            <div className="lg-bar">
              <i style={{ width: `${progress}%`, background: 'var(--lg-green)' }} />
            </div>
            <button type="button" className="lg-sec-link" onClick={() => abort.current?.abort()}>
              取消上传
            </button>
          </div>
        )}

        <form onSubmit={(e) => void submit(e)}>
          <div className="lg-field">
            <label htmlFor="lg-ep-user">用户名</label>
            <div className="lg-input-wrap readonly">
              <Icon name="user" size={18} />
              <input id="lg-ep-user" value={me.username} readOnly />
            </div>
          </div>
          <div className="lg-field">
            <label htmlFor="lg-ep-nick">昵称</label>
            <div className="lg-input-wrap">
              <Icon name="edit" size={18} />
              <input
                id="lg-ep-nick"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={50}
                placeholder="操作记录中显示的名字"
              />
            </div>
          </div>
          <div className="lg-field">
            <label htmlFor="lg-ep-phone">手机号</label>
            <div className="lg-input-wrap">
              <Icon name="phone" size={18} />
              <input
                id="lg-ep-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                placeholder="请输入手机号"
              />
            </div>
          </div>
          <button type="submit" className="lg-btn lg-btn-primary" disabled={busy || progress !== null}>
            {busy ? '保存中…' : '保存资料'}
          </button>
        </form>
      </Card>
    </Page>
  )
}

function Password() {
  const qc = useQueryClient()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  if (isMiniProgram()) {
    return (
      <Page title="修改密码">
        <Card>
          <Empty title="暂不支持在此修改密码" icon="lock">
            请返回小程序管理您的账号安全设置
          </Empty>
          <button
            type="button"
            className="lg-btn lg-btn-primary"
            style={{ marginTop: 12 }}
            onClick={() => {
              backToMiniProgram()
            }}
          >
            返回小程序
          </button>
        </Card>
      </Page>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (lock.current) return
    if (!oldPassword) {
      Toast.show('请输入当前密码')
      return
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(newPassword)) {
      Toast.show('新密码需 8–64 个字符，且包含字母和数字')
      return
    }
    if (newPassword !== confirm) {
      Toast.show('两次密码不一致')
      return
    }
    lock.current = true
    const requestToken = useSession.getState().token
    setBusy(true)
    try {
      const result = await unwrap(api.PUT('/api/v1/auth/me/password', { body: { oldPassword, newPassword } }))
      if (useSession.getState().token !== requestToken) return
      useSession.getState().setSession(result.token, result.expiresAt)
      if (result.user) qc.setQueryData(authKeys.me, result.user)
      setOldPassword('')
      setNewPassword('')
      setConfirm('')
      Toast.show({ content: '密码已修改', duration: 3000 })
    } catch (err) {
      showFailure(err)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Page title="修改密码">
      <Card>
        <form onSubmit={(e) => void submit(e)}>
          <div className="lg-field">
            <label htmlFor="lg-cp-old">当前密码</label>
            <div className="lg-input-wrap">
              <Icon name="lock" size={18} />
              <input
                id="lg-cp-old"
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="请输入当前密码"
              />
            </div>
          </div>
          <div className="lg-field">
            <label htmlFor="lg-cp-new">新密码</label>
            <div className="lg-input-wrap">
              <Icon name="shield" size={18} />
              <input
                id="lg-cp-new"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                maxLength={64}
                autoComplete="new-password"
                placeholder="8–64 位，包含字母和数字"
              />
            </div>
          </div>
          <div className="lg-field">
            <label htmlFor="lg-cp-ok">确认新密码</label>
            <div className="lg-input-wrap">
              <Icon name="check" size={18} />
              <input
                id="lg-cp-ok"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                placeholder="请再次输入新密码"
              />
            </div>
          </div>
          <p className="lg-hint">密码长度 8 ~ 64 位，须同时包含字母和数字。</p>
          <button type="submit" className="lg-btn lg-btn-primary" disabled={busy}>
            {busy ? '提交中…' : '确认修改'}
          </button>
        </form>
      </Card>
    </Page>
  )
}

function companyStanding(status: string | undefined, expiredAt: string | null | undefined) {
  const inactive = status === 'inactive'
  const days = expiredAt ? dayjs(expiredAt).diff(dayjs(), 'day', true) : null
  const expired = days != null && days <= 0
  const soon = days != null && days > 0 && days <= 30
  return {
    label: inactive ? '已停用' : '正常',
    tone: inactive || expired ? 'danger' : soon ? 'warning' : 'success',
    expiry: !expiredAt
      ? '长期有效'
      : expired
        ? `已于 ${fmtDate(expiredAt)} 过期`
        : soon
          ? `有效期至 ${fmtDate(expiredAt)} · 剩 ${Math.ceil(days)} 天`
          : `有效期至 ${fmtDate(expiredAt)}`,
  } as const
}

function CompanyInfo() {
  const company = useCurrentCompany()
  const cid = useCompanyId()
  const base = `/h5/${cid}`
  const summary = useQuery(appDeviceSummaryQuery(cid))
  const sites = useQuery(appSitesQuery(cid))
  const appProfile = useQuery({ ...appCompanyQuery(cid), retry: false, meta: { silent: true } })
  const tenantProfile = useQuery({
    ...manageableCompanyQuery(cid),
    enabled: company?.manageable === true && appProfile.isError,
    retry: false,
  })
  const profile = appProfile.data ?? tenantProfile.data
  const name = profile?.name || company?.name || '当前企业'
  const logo = profile?.logo || company?.logo
  const standing = companyStanding(profile?.status ?? company?.status, profile ? profile.expiredAt : company?.expiredAt)
  const description = profile?.description.trim() ?? ''
  const contact = [
    profile?.contactPerson.trim() ? { label: '联系人', value: profile.contactPerson.trim() } : null,
    profile?.contactPhone.trim()
      ? {
          label: '电话',
          value: (
            <a style={{ color: 'var(--lg-green)' }} href={`tel:${profile.contactPhone.replace(/[^\d+]/g, '')}`}>
              {profile.contactPhone.trim()}
            </a>
          ),
        }
      : null,
    profile?.contactEmail.trim()
      ? {
          label: '邮箱',
          value: (
            <a style={{ color: 'var(--lg-green)' }} href={`mailto:${profile.contactEmail.trim()}`}>
              {profile.contactEmail.trim()}
            </a>
          ),
        }
      : null,
    profile?.address.trim() ? { label: '地址', value: profile.address.trim() } : null,
    profile ? { label: '创建于', value: fmtDate(profile.createdAt) } : null,
  ].filter((item) => item != null)

  return (
    <Page title="企业资料">
      <Card>
        <div className="lg-row">
          <span
            className="lg-tile lg-tile-lg"
            style={{ background: 'linear-gradient(150deg,#11916a,#08573f)', overflow: 'hidden' }}
          >
            {logo ? (
              <img src={logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <Icon name="leaf" size={28} />
            )}
          </span>
          <div className="lg-grow">
            <div style={{ fontSize: 18, fontWeight: 850 }}>{name}</div>
            <div className="lg-tag-row" style={{ marginTop: 6 }}>
              <StatusTag tone={standing.tone}>{standing.label}</StatusTag>
              <StatusTag tone="plain">{standing.expiry}</StatusTag>
            </div>
          </div>
        </div>
        {description && <p className="lg-hint">{description}</p>}
        <div className="lg-stat-blocks">
          <Link to={`${base}/sites`} className="lg-stat-block lg-press">
            <div className="lg-stat-num">{summary.data?.siteCount ?? '—'}</div>
            <div className="lg-stat-lab">园区</div>
          </Link>
          <Link to={`${base}/device-list`} className="lg-stat-block lg-press">
            <div className="lg-stat-num">{summary.data?.deviceCount ?? '—'}</div>
            <div className="lg-stat-lab">设备</div>
          </Link>
          {profile && (
            <div className="lg-stat-block">
              <div className="lg-stat-num">{profile.memberCount}</div>
              <div className="lg-stat-lab">成员</div>
            </div>
          )}
        </div>
      </Card>

      {contact.length > 0 && (
        <Card title="企业信息">
          <DetailList items={contact} />
        </Card>
      )}

      <Card
        title="企业园区"
        extra={
          <Link className="lg-sec-link" to={`${base}/sites`}>
            全部园区
            <Icon name="chevR" size={15} />
          </Link>
        }
      >
        {sites.isPending ? (
          <Loading />
        ) : sites.isError ? (
          <Failure error={sites.error} retry={() => void sites.refetch()} />
        ) : !sites.data?.length ? (
          <Empty title="暂无园区" icon="pin" />
        ) : (
          sites.data.slice(0, 6).map((site, i) => (
            <div key={site.id}>
              {i > 0 && <div className="lg-divider" />}
              <SitePreview site={site} />
            </div>
          ))
        )}
      </Card>
    </Page>
  )
}

function DeviceInfo() {
  const cid = useCompanyId()
  const types = useDeviceTypes()
  const [params] = useSearchParams()
  const sn = params.get('deviceSn')?.trim() || ''
  const q = useQuery({ ...mobileDeviceQuery(cid, sn), enabled: Boolean(sn) })
  const alarms = useQuery({ ...scopedUnprocessedCountQuery(cid, { deviceSn: sn }), enabled: Boolean(sn) })
  const d = q.data
  const typeName = types.nameOf(d?.deviceTypeId)
  const isVideo = isVideoDeviceType(typeName)
  const located = d != null && isValidLngLat(d.longitude, d.latitude)
  const type = d?.deviceTypeId == null ? undefined : types.byId.get(d.deviceTypeId)
  const alarmCount = alarms.data?.count ?? 0
  const kind = deviceGlyphKind(type?.name)
  const tile = deviceTileStyle(typeName)

  return (
    <Page title="设备资料">
      {!sn ? (
        <Card>
          <Empty title="请选择设备" icon="devices" />
        </Card>
      ) : q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <Failure error={q.error} retry={() => void q.refetch()} />
      ) : (
        d && (
          <>
            <Card>
              <div className="lg-row">
                <span className="lg-tile lg-tile-lg" style={{ background: tile.bg }}>
                  <Icon name={tile.icon} size={24} />
                </span>
                <div className="lg-grow">
                  <div style={{ fontSize: 18, fontWeight: 850 }}>{d.name}</div>
                  <div className="lg-list-sub">{typeName}</div>
                </div>
                <DeviceStatus online={d.online} onlineState={d.onlineState} />
              </div>
            </Card>

            <Card>
              <DetailList
                items={[
                  { label: '设备 SN', value: d.deviceSn },
                  { label: '设备状态', value: deviceUseLabel(d.status, d.onlineState) },
                  ...(!isVideo ? [{ label: '采集周期', value: `${d.readInterval} 秒` }] : []),
                  { label: '资料更新', value: fmtDateTime(d.updatedAt) },
                ]}
              />
              {d.description && <p className="lg-hint">{d.description}</p>}
            </Card>

            {located && (
              <Card title="安装位置">
                <div style={{ height: 220, borderRadius: 18, overflow: 'hidden' }}>
                  <GeoMap
                    height="100%"
                    center={[d.longitude ?? 0, d.latitude ?? 0]}
                    zoom={17}
                    pitch={45}
                    defaultLayer="img"
                    showLayerControl={false}
                    zoomControl={false}
                  >
                    {(alarms.isSuccess || alarms.isError) && (
                      <MapMarker
                        position={[d.longitude ?? 0, d.latitude ?? 0]}
                        interactive={false}
                        icon={deviceMarkerIcon({
                          name: d.name,
                          online: d.online,
                          alarms: alarmCount,
                          kind,
                          iconUrl: type?.iconUrl || undefined,
                          theme: 'light',
                        })}
                        title={deviceMarkerTitle({ name: d.name, online: d.online, alarms: alarmCount, kind })}
                      />
                    )}
                  </GeoMap>
                </div>
              </Card>
            )}

            {!isVideo && !!d.sensors.length && (
              <Card title="传感器通道">
                {d.sensors.map((sensor, i) => (
                  <div key={sensor.channel}>
                    {i > 0 && <div className="lg-divider" />}
                    <div style={{ padding: '8px 0' }}>
                      <div className="lg-list-name">{channelName(sensor)}</div>
                      <div className="lg-list-sub">
                        通道 {sensor.channel} · 单位 {sensor.unit || '无'} · 量程 {sensor.rangeMin} ~ {sensor.rangeMax}{' '}
                        · 分辨率 {sensor.resolution || '未配置'}
                      </div>
                    </div>
                  </div>
                ))}
              </Card>
            )}

            {!isVideo && !!d.relays.length && (
              <Card title="继电器通道">
                {d.relays.map((relay, i) => (
                  <div key={relay.channel}>
                    {i > 0 && <div className="lg-divider" />}
                    <div style={{ padding: '8px 0' }}>
                      <div className="lg-list-name">{channelName(relay)}</div>
                      <div className="lg-list-sub">通道 {relay.channel}</div>
                    </div>
                  </div>
                ))}
              </Card>
            )}
          </>
        )
      )}
    </Page>
  )
}

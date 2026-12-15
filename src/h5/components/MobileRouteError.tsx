import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router'
import { errorText } from '@/api/errors'
import { backToMiniProgram, isMiniProgram, relaunchMiniProgramLogin } from '@/shared/miniprogram'
import { Icon } from './Icon'

function routeErrorMessage(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    if (typeof error.data === 'string' && error.data) return error.data
    if (error.statusText) return error.statusText
    return `请求失败 (${error.status})`
  }
  return errorText(error)
}

export function MobileRouteError() {
  const error = useRouteError()
  const navigate = useNavigate()
  const embedded = isMiniProgram()
  const unauthorized = isRouteErrorResponse(error) && error.status === 401

  const handleAction = () => {
    if (embedded) {
      if (unauthorized && relaunchMiniProgramLogin('expired')) return
      if (backToMiniProgram()) return
    }
    navigate('/h5', { replace: true })
  }

  return (
    <div className="h5-app">
      <div className="h5-page">
        <div className="lg-card lg-empty" style={{ marginTop: 48 }}>
          <div className="lg-empty-halo" style={{ color: 'var(--lg-red)' }}>
            <Icon name="alert" size={28} />
          </div>
          <div className="lg-empty-title">暂时无法打开页面</div>
          <div className="lg-empty-desc">{routeErrorMessage(error)}</div>
          <button type="button" className="lg-btn lg-btn-primary" style={{ marginTop: 20 }} onClick={handleAction}>
            {embedded ? (unauthorized ? '返回重新登录' : '返回小程序') : '返回首页'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function MobileNotFound({ onHome }: { onHome: () => void }) {
  const embedded = isMiniProgram()
  const handleAction = () => {
    if (embedded && backToMiniProgram()) return
    onHome()
  }
  return (
    <div className="h5-app">
      <div className="h5-page">
        <div className="lg-card lg-empty" style={{ marginTop: 48 }}>
          <div className="lg-empty-halo">
            <Icon name="search" size={28} />
          </div>
          <div className="lg-empty-title">页面不存在</div>
          <div className="lg-empty-desc">链接可能已失效或地址有误</div>
          <button type="button" className="lg-btn lg-btn-primary" style={{ marginTop: 20 }} onClick={handleAction}>
            {embedded ? '返回小程序' : '返回首页'}
          </button>
        </div>
      </div>
    </div>
  )
}

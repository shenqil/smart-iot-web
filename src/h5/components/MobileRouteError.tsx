import { Button, ErrorBlock } from 'antd-mobile'
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router'
import { errorText } from '@/api/errors'
import { backToMiniProgram, isMiniProgram, relaunchMiniProgramLogin } from '@/shared/miniprogram'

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
    <div className="mobile-content">
      <ErrorBlock title="暂时无法打开页面" description={routeErrorMessage(error)} />
      <Button block onClick={handleAction}>
        {embedded ? (unauthorized ? '返回重新登录' : '返回小程序') : '返回首页'}
      </Button>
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
    <div className="mobile-content">
      <ErrorBlock status="empty" title="页面不存在" />
      <Button block onClick={handleAction}>
        {embedded ? '返回小程序' : '返回首页'}
      </Button>
    </div>
  )
}

import { logout } from '@shared/api/auth'
import { Button, ErrorBlock, NavBar } from 'antd-mobile'
import { backToMiniProgram, isMiniProgram } from '@/shared/miniprogram'

export default function MobileNoCompanyPage() {
  const embedded = isMiniProgram()
  return (
    <div className="mobile-page">
      {!embedded && (
        <div className="mobile-topbar">
          <NavBar back={null}>智能物联网</NavBar>
        </div>
      )}
      <div className="mobile-content">
        <ErrorBlock status="empty" title="暂无可访问的企业" description="请联系企业管理员确认企业成员与访问权限" />
        {embedded ? (
          <Button
            block
            onClick={() => {
              backToMiniProgram()
            }}
          >
            返回小程序
          </Button>
        ) : (
          <Button block onClick={() => logout()}>
            退出登录
          </Button>
        )}
      </div>
    </div>
  )
}

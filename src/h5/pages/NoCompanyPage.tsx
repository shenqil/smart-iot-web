import { logout } from '@shared/api/auth'
import { backToMiniProgram, isMiniProgram } from '@/shared/miniprogram'
import { Icon } from '../ui'

export default function MobileNoCompanyPage() {
  const embedded = isMiniProgram()
  return (
    <div className="h5-app">
      <div className="h5-page">
        <div className="lg-card lg-empty" style={{ marginTop: 48 }}>
          <div className="lg-empty-halo">
            <Icon name="building" size={28} />
          </div>
          <div className="lg-empty-title">暂无可访问的企业</div>
          <div className="lg-empty-desc">请联系企业管理员确认企业成员与访问权限</div>
          {embedded ? (
            <button
              type="button"
              className="lg-btn lg-btn-primary"
              style={{ marginTop: 20 }}
              onClick={() => {
                backToMiniProgram()
              }}
            >
              返回小程序
            </button>
          ) : (
            <button type="button" className="lg-btn lg-btn-danger" style={{ marginTop: 20 }} onClick={() => logout()}>
              <Icon name="logout" size={17} />
              退出登录
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

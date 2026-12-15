import { createPortal } from 'react-dom'
import { useVersionCheck } from '@/shared/hooks/useVersionCheck'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { mobileContainer } from './feedback'
import { Icon } from './Icon'

export function VersionUpdateDialog() {
  const { visible, countdown, reload } = useVersionCheck()
  useBodyScrollLock(visible)
  if (!visible || typeof document === 'undefined') return null

  return createPortal(
    <div className="lg-overlay lg-overlay-center" role="dialog" aria-modal="true" aria-label="新版本发布">
      <div className="lg-scrim" />
      <div className="lg-dialog lg-glass-strong">
        <div className="lg-empty-halo" style={{ marginBottom: 14 }}>
          <Icon name="refresh" size={26} className="lg-spin" />
        </div>
        <h3 className="lg-dialog-title">新版本发布</h3>
        <div className="lg-dialog-body">
          <p style={{ margin: '0 0 8px' }}>检测到新版本已发布，需要重新加载页面以使用最新功能。</p>
          <p className="lg-muted" style={{ margin: 0 }}>
            {countdown > 0 ? `${countdown} 秒后自动重新加载` : '正在重新加载…'}
          </p>
        </div>
        <button type="button" className="lg-btn lg-btn-primary" onClick={reload}>
          立即重新加载
        </button>
      </div>
    </div>,
    mobileContainer(),
  )
}

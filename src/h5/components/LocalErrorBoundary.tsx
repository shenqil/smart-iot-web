import { Component, type ErrorInfo, type ReactNode } from 'react'
import { errorText } from '@/api/errors'
import { Icon } from './Icon'

export interface LocalErrorBoundaryProps {
  children: ReactNode
  fallbackTitle?: string
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode)
  onCatch?: (error: Error, errorInfo: ErrorInfo) => void
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * 局部微隔离错误边界：
 * 隔离高风险第三方库（ezuikit-js 视频流、ECharts 遥测图表、MapLibre GL 地图）的渲染异常。
 */
export class LocalErrorBoundary extends Component<LocalErrorBoundaryProps, State> {
  override state: State = {
    hasError: false,
    error: null,
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.props.onCatch?.(error, errorInfo)
  }

  reset = () => {
    this.setState({ hasError: false, error: null })
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const { fallback, fallbackTitle = '该组件加载异常' } = this.props
    const error = this.state.error ?? new Error('未知异常')

    if (typeof fallback === 'function') {
      return fallback(error, this.reset)
    }

    if (fallback) {
      return fallback
    }

    return (
      <div className="lg-card lg-empty" role="alert">
        <div className="lg-empty-halo" style={{ color: 'var(--lg-red)' }}>
          <Icon name="alert" size={24} />
        </div>
        <div className="lg-empty-title">{fallbackTitle}</div>
        <div className="lg-empty-desc">{errorText(error) || '渲染遇到问题，您可以尝试重新加载'}</div>
        <button type="button" className="lg-btn lg-btn-ghost lg-btn-sm" style={{ marginTop: 14 }} onClick={this.reset}>
          重试
        </button>
      </div>
    )
  }
}

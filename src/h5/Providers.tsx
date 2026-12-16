import { type ReactNode, useEffect } from 'react'
import { isMiniProgram } from '@/shared/miniprogram'
import { bindNotify, type NoticeDialog } from '@/shared/notify'
import { FeedbackHost, mobileDialog, mobileToast } from './components/feedback'
import { GlassBackground } from './components/GlassBackground'
import { useVisualViewport } from './hooks/useVisualViewport'
import './styles/index.css'

function FeedbackBridge() {
  useEffect(() => {
    const dialog = (options: NoticeDialog, confirmOnly: boolean) => {
      void mobileDialog.confirm({
        title: options.title,
        content: options.content,
        confirmText: options.okText ?? '确定',
        cancelText: options.cancelText ?? '取消',
        danger: options.okButtonProps?.danger,
        confirmOnly,
        onConfirm: options.onOk,
        onCancel: options.onCancel,
        afterClose: options.afterClose,
      })
    }
    const unbind = bindNotify({
      success: (content) => mobileToast.show({ content }),
      info: (content) => mobileToast.show({ content }),
      warning: (content) => mobileToast.show({ content }),
      error: (content) => mobileToast.show({ content, duration: 2800 }),
      modal: { confirm: (options) => dialog(options, false), warning: (options) => dialog(options, true) },
    })
    return () => {
      unbind()
      mobileDialog.clear()
      mobileToast.clear()
    }
  }, [])
  return null
}

export default function MobileProviders({ children }: { children: ReactNode }) {
  useVisualViewport()
  const embedded = isMiniProgram()
  return (
    <div className={`mobile-root${embedded ? ' is-mp-embed' : ''}`}>
      <GlassBackground />
      <FeedbackBridge />
      <FeedbackHost />
      {children}
    </div>
  )
}

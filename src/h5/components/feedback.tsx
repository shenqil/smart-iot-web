import { type ReactNode, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { errorText } from '@/api/errors'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

interface ToastItem {
  id: number
  content: ReactNode
}

export interface DialogOptions {
  title?: ReactNode
  content?: ReactNode
  confirmText?: string
  cancelText?: string
  danger?: boolean
  confirmOnly?: boolean
  onConfirm?: () => unknown
  onCancel?: () => unknown
  afterClose?: () => void
}

interface ActiveDialog extends DialogOptions {
  id: number
  resolve: (ok: boolean) => void
}

type Listener = () => void
const listeners = new Set<Listener>()
let nextId = 1
let currentToast: ToastItem | null = null
let toastTimer: ReturnType<typeof setTimeout> | null = null
let currentDialog: ActiveDialog | null = null

const emit = () => {
  for (const fn of listeners) fn()
}

export const mobileContainer = () => document.querySelector<HTMLElement>('.mobile-root') ?? document.body

export const mobileToast = {
  show(input: ReactNode | { content: ReactNode; duration?: number; icon?: string }) {
    const content =
      typeof input === 'object' && input !== null && 'content' in input ? input.content : (input as ReactNode)
    const duration =
      typeof input === 'object' && input !== null && 'duration' in input && typeof input.duration === 'number'
        ? input.duration
        : 2200
    if (toastTimer) clearTimeout(toastTimer)
    currentToast = { id: nextId++, content }
    emit()
    if (duration > 0) {
      toastTimer = setTimeout(() => {
        currentToast = null
        emit()
      }, duration)
    }
  },
  clear() {
    if (toastTimer) clearTimeout(toastTimer)
    currentToast = null
    emit()
  },
}

export const showFailure = (e: unknown) => mobileToast.show({ content: errorText(e), duration: 2800 })

export const mobileDialog = {
  confirm(opts: DialogOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      currentDialog = { ...opts, id: nextId++, resolve }
      emit()
    })
  },
  alert(opts: DialogOptions): Promise<boolean> {
    return mobileDialog.confirm({ ...opts, confirmOnly: true })
  },
  clear() {
    if (currentDialog) {
      currentDialog.resolve(false)
      currentDialog.afterClose?.()
      currentDialog = null
      emit()
    }
  },
}

export function FeedbackHost() {
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  useBodyScrollLock(Boolean(currentDialog))

  useEffect(() => {
    const update = () => setTick((t) => t + 1)
    listeners.add(update)
    return () => {
      listeners.delete(update)
    }
  }, [])

  const closeDialog = async (ok: boolean) => {
    const d = currentDialog
    if (!d || busy) return
    setBusy(true)
    try {
      if (ok) await d.onConfirm?.()
      else await d.onCancel?.()
      currentDialog = null
      d.resolve(ok)
      d.afterClose?.()
      emit()
    } finally {
      setBusy(false)
    }
  }

  const container = typeof document !== 'undefined' ? mobileContainer() : null
  if (!container) return null

  return createPortal(
    <>
      {currentToast && (
        <div key={currentToast.id} className="lg-toast" role="status" aria-live="polite">
          {currentToast.content}
        </div>
      )}
      {currentDialog && (
        <div className="lg-overlay lg-overlay-center" role="dialog" aria-modal="true">
          <button
            type="button"
            tabIndex={-1}
            aria-label="关闭弹窗"
            className="lg-scrim"
            onClick={() => {
              if (!currentDialog?.confirmOnly) void closeDialog(false)
            }}
          />
          <div className="lg-dialog lg-glass-strong">
            {currentDialog.title && <h3 className="lg-dialog-title">{currentDialog.title}</h3>}
            {currentDialog.content && <div className="lg-dialog-body">{currentDialog.content}</div>}
            <div className="lg-dialog-actions">
              {!currentDialog.confirmOnly && (
                <button
                  type="button"
                  className="lg-btn lg-btn-ghost"
                  disabled={busy}
                  onClick={() => void closeDialog(false)}
                >
                  {currentDialog.cancelText ?? '取消'}
                </button>
              )}
              <button
                type="button"
                className={`lg-btn ${currentDialog.danger ? 'lg-btn-danger-solid' : 'lg-btn-primary'}`}
                disabled={busy}
                onClick={() => void closeDialog(true)}
              >
                {busy ? '处理中…' : (currentDialog.confirmText ?? '确定')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    container,
  )
}

import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { mobileContainer } from './feedback'
import { Icon } from './Icon'

export function Sheet({
  title,
  visible,
  close,
  children,
  headerExtra,
  footer,
  dismissible = true,
  className,
}: {
  title: string
  visible: boolean
  close: () => void
  children: ReactNode
  headerExtra?: ReactNode
  footer?: ReactNode
  dismissible?: boolean
  className?: string
}) {
  const id = useId()
  useBodyScrollLock(visible)

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible, dismissible, close])

  if (!visible || typeof document === 'undefined') return null

  return createPortal(
    <div className="lg-overlay" role="dialog" aria-modal="true" aria-labelledby={id}>
      <button
        type="button"
        tabIndex={-1}
        aria-label="遮罩背景"
        className="lg-scrim"
        onClick={() => {
          if (dismissible) close()
        }}
      />
      <div className={`lg-sheet lg-glass-strong${className ? ` ${className}` : ''}`}>
        <div className="lg-sheet-grab" aria-hidden="true" />
        <div className="lg-sheet-head">
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="lg-sec-link"
            aria-label={`关闭${title}`}
            disabled={!dismissible}
            onClick={close}
          >
            完成
          </button>
        </div>
        {headerExtra && <div className="lg-sheet-subhead">{headerExtra}</div>}
        <section className="lg-sheet-body">{children}</section>
        {footer && <div className="lg-sheet-footer">{footer}</div>}
      </div>
    </div>,
    mobileContainer(),
  )
}

/** 同一层点选。单选传 value，多选传 values，点中的值交给 onChange。 */
export function FilterOptions({
  label,
  value,
  values,
  options,
  onChange,
}: {
  label: string
  value?: string
  values?: readonly string[]
  options: { label: string; value: string }[]
  onChange: (value: string) => void
}) {
  const selected = values ?? (value != null ? [value] : [])
  return (
    <fieldset className="lg-filter-group">
      <legend>{label}</legend>
      <div className="lg-chips" style={{ marginBottom: 0 }}>
        {options.map((option) => {
          const active = selected.includes(option.value)
          return (
            <button
              key={option.value || `${label}-all`}
              type="button"
              aria-pressed={active}
              className={`lg-chip${active ? ' active' : ''}`}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export interface CompactSwitchOption<T extends string = string> {
  key: T
  label: string
}

/** 滚动收缩态下的紧凑切换按钮（点击弹出选项菜单） */
export function CompactSwitch<T extends string>({
  value,
  options,
  onChange,
  ariaLabel = '切换状态',
  placeholder,
}: {
  value: T
  options: readonly CompactSwitchOption<T>[]
  onChange: (value: T) => void
  ariaLabel?: string
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const label = options.find((o) => o.key === value)?.label ?? placeholder ?? options[0]?.label

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className="lg-compact-switch">
      <button
        type="button"
        className={`lg-compact-switch-btn${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${ariaLabel}：${label ?? ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{label}</span>
        <Icon name="caret" size={13} className="lg-compact-switch-caret" />
      </button>
      {open && (
        <div className="lg-compact-switch-menu lg-glass-strong" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => {
            const active = opt.key === value
            return (
              <button
                key={opt.key}
                type="button"
                role="option"
                aria-selected={active}
                className={`lg-compact-switch-opt${active ? ' is-active' : ''}`}
                onClick={() => {
                  onChange(opt.key)
                  setOpen(false)
                }}
              >
                <span>{opt.label}</span>
                {active && <Icon name="check" size={14} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function SearchFilterBar({
  value,
  onChange,
  placeholder,
  onFilter,
  filterLabel = '筛选',
  filterActive = false,
  sticky = true,
  trailing,
  className,
  onFocus,
  onBlur,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onFilter?: () => void
  filterLabel?: string
  filterActive?: boolean
  sticky?: boolean
  trailing?: ReactNode
  className?: string
  onFocus?: () => void
  onBlur?: () => void
}) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    if (!sticky) {
      setStuck(false)
      return
    }
    const sentinel = sentinelRef.current
    if (!sentinel || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        const tabBox = sentinel.closest('.h5-tab-container')
        if (tabBox instanceof HTMLElement && getComputedStyle(tabBox).display === 'none') return
        setStuck(!entry.isIntersecting && entry.boundingClientRect.top <= 0)
      },
      { threshold: [0, 1] },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [sticky])

  return (
    <>
      {sticky && <div ref={sentinelRef} className="lg-sticky-sentinel" aria-hidden="true" />}
      <div
        className={`lg-searchbar lg-glass-strong${sticky && stuck ? ' is-stuck' : ''}${className ? ` ${className}` : ''}`}
        style={sticky ? undefined : { position: 'relative' }}
      >
        <div className="lg-searchbox">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            onFocus={onFocus}
            onBlur={onBlur}
          />
          {value && (
            <button type="button" className="lg-search-clear" aria-label="清除搜索" onClick={() => onChange('')}>
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
        {trailing}
        {onFilter && (
          <button type="button" className="lg-icon-btn lg-filter-btn" aria-label={filterLabel} onClick={onFilter}>
            <Icon name="filter" size={18} />
            {filterActive && <span className="lg-filter-dot" aria-hidden="true" />}
          </button>
        )}
      </div>
    </>
  )
}

export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value?: string
  options: { label: string; value: string }[]
  onChange: (v: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === (value ?? ''))
  return (
    <>
      <button
        type="button"
        className="lg-list-row"
        disabled={!options.length}
        onClick={() => setOpen(true)}
        aria-label={`${label}：${selected?.label ?? '请选择'}`}
      >
        <span className="lg-grow lg-list-name">{label}</span>
        <span className="lg-muted">{selected?.label ?? '请选择'}</span>
        <span className="lg-chev">
          <Icon name="chevR" size={16} />
        </span>
      </button>
      <Sheet title={label} visible={open} close={() => setOpen(false)}>
        {options.map((opt) => {
          const active = opt.value === (value ?? '')
          return (
            <button
              key={opt.value || 'all'}
              type="button"
              className={`lg-pick-row${active ? ' sel' : ''}`}
              onClick={() => {
                onChange(opt.value)
                setOpen(false)
              }}
            >
              <span className="lg-grow lg-list-name">{opt.label}</span>
              {active && (
                <span style={{ color: 'var(--lg-green)' }}>
                  <Icon name="check" size={18} />
                </span>
              )}
            </button>
          )
        })}
      </Sheet>
    </>
  )
}

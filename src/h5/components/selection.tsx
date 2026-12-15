import { type ReactNode, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { mobileContainer } from './feedback'
import { Icon } from './Icon'

export function Sheet({
  title,
  visible,
  close,
  children,
  footer,
  dismissible = true,
  className,
}: {
  title: string
  visible: boolean
  close: () => void
  children: ReactNode
  footer?: ReactNode
  dismissible?: boolean
  className?: string
}) {
  const id = useId()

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

export function SearchFilterBar({
  value,
  onChange,
  placeholder,
  onFilter,
  filterLabel = '筛选',
  filterActive = false,
  sticky = true,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onFilter?: () => void
  filterLabel?: string
  filterActive?: boolean
  sticky?: boolean
}) {
  return (
    <div className="lg-searchbar" style={sticky ? undefined : { position: 'static' }}>
      <div className="lg-searchbox lg-glass-strong">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {value && (
          <button type="button" className="lg-search-clear" aria-label="清除搜索" onClick={() => onChange('')}>
            <Icon name="close" size={13} />
          </button>
        )}
      </div>
      {onFilter && (
        <button type="button" className="lg-filter-btn lg-glass-strong" aria-label={filterLabel} onClick={onFilter}>
          <Icon name="filter" size={19} />
          {filterActive && <span className="lg-filter-dot" aria-hidden="true" />}
        </button>
      )}
    </div>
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

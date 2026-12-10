import { Button, List, Picker, Popup, SearchBar } from 'antd-mobile'
import { type ReactNode, useId, useState } from 'react'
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
  return (
    <Popup
      getContainer={mobileContainer}
      visible={visible}
      onMaskClick={() => {
        if (dismissible) close()
      }}
      onClose={() => {
        if (dismissible) close()
      }}
      destroyOnClose
      bodyClassName={className ? `h5-sheet ${className}` : 'h5-sheet'}
    >
      <div className="h5-sheet-header">
        <h2 id={id}>{title}</h2>
        <Button fill="none" aria-label={`关闭${title}`} disabled={!dismissible} onClick={close}>
          完成
        </Button>
      </div>
      <section className="h5-sheet-body" aria-labelledby={id}>
        {children}
      </section>
      {footer && <div className="h5-sheet-footer">{footer}</div>}
    </Popup>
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
    <fieldset className="h5-filter-group">
      <legend>{label}</legend>
      <div className="h5-filter-options">
        {options.map((option) => (
          <button
            key={option.value || `${label}-all`}
            type="button"
            aria-pressed={selected.includes(option.value)}
            className={selected.includes(option.value) ? 'is-current' : undefined}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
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
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onFilter?: () => void
  filterLabel?: string
  filterActive?: boolean
}) {
  return (
    <div className="h5-search-row">
      <SearchBar value={value} onChange={onChange} placeholder={placeholder} />
      {onFilter && (
        <button
          type="button"
          className={`h5-icon-button h5-search-filter-btn${filterActive ? ' is-active' : ''}`}
          aria-label={filterLabel}
          onClick={onFilter}
        >
          <Icon name="filter" size={20} />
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
  const [open, setOpen] = useState(false),
    selected = options.find((o) => o.value === (value ?? ''))
  return (
    <>
      <List className="h5-select-field">
        <List.Item
          arrow
          disabled={!options.length}
          onClick={() => setOpen(true)}
          extra={selected?.label ?? '请选择'}
          aria-label={`${label}：${selected?.label ?? '请选择'}`}
        >
          {label}
        </List.Item>
      </List>
      <Picker
        getContainer={mobileContainer}
        title={label}
        visible={open}
        onClose={() => setOpen(false)}
        columns={[options]}
        value={[selected?.value ?? null]}
        onConfirm={(v) => {
          if (v[0] != null) onChange(String(v[0]))
        }}
      />
    </>
  )
}

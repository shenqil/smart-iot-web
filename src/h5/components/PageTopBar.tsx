import type { ReactNode, Ref } from 'react'
import { Icon } from './Icon'

export interface PageSearchConfig {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onFilter?: () => void
  filterLabel?: string
  filterActive?: boolean
  /** 融合到顶部栏时显示在搜索框右侧的紧凑控件 */
  trailing?: ReactNode
}

export function PageTopBar({
  ref,
  title,
  showBack,
  onBack,
  scrolled,
  scrolledAction,
  merged = false,
  search,
  onSearchFocusChange,
}: {
  ref?: Ref<HTMLElement>
  title: ReactNode
  showBack: boolean
  onBack: () => void
  scrolled: boolean
  scrolledAction?: ReactNode
  merged?: boolean
  search?: PageSearchConfig
  onSearchFocusChange?: (focused: boolean) => void
}) {
  const showMergedSearch = merged && !!search

  return (
    <header
      ref={ref}
      className={`lg-topbar lg-glass-strong${scrolled ? ' is-scrolled' : ''}${showMergedSearch ? ' is-merged' : ''}`}
    >
      {showBack ? (
        <button type="button" className="lg-icon-btn" onClick={onBack} aria-label="返回">
          <Icon name="chevL" size={20} />
        </button>
      ) : (
        <span className="lg-topbar-spacer" />
      )}

      {showMergedSearch ? (
        <div className="lg-topbar-search">
          <div className="lg-topbar-searchbox">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              placeholder={search.placeholder}
              aria-label={search.placeholder}
              onFocus={() => onSearchFocusChange?.(true)}
              onBlur={() => onSearchFocusChange?.(false)}
            />
            {search.value && (
              <button
                type="button"
                className="lg-search-clear"
                aria-label="清除搜索"
                onClick={() => search.onChange('')}
              >
                <Icon name="close" size={13} />
              </button>
            )}
          </div>
          {search.trailing}
          {search.onFilter && (
            <button
              type="button"
              className="lg-icon-btn lg-topbar-filter"
              aria-label={search.filterLabel ?? '筛选'}
              onClick={search.onFilter}
            >
              <Icon name="filter" size={18} />
              {search.filterActive && <span className="lg-filter-dot" aria-hidden="true" />}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="lg-topbar-title lg-ellipsis">{title}</div>
          {scrolled && scrolledAction ? (
            <div className="lg-topbar-action">{scrolledAction}</div>
          ) : (
            <span className="lg-topbar-spacer" />
          )}
        </>
      )}
    </header>
  )
}

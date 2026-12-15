import { type ReactNode, useEffect, useRef, useState } from 'react'
import { PullRefresh } from './PullRefresh'
import { Empty, Failure, Loading } from './primitives'

export interface MobileListViewProps<T> {
  items: readonly T[]
  renderItem: (item: T, index: number) => ReactNode
  keyExtractor: (item: T, index: number) => string | number
  isPending?: boolean
  isError?: boolean
  error?: unknown
  onRetry?: () => void
  hasMore?: boolean
  loadMore?: () => Promise<void>
  onRefresh?: () => Promise<void>
  emptyTitle?: string
  emptyContent?: ReactNode
  header?: ReactNode
  footer?: ReactNode
  /** 是否用玻璃卡片包裹列表项 */
  cardWrap?: boolean
}

function LoadMoreSentinel({ hasMore, loadMore }: { hasMore: boolean; loadMore: () => Promise<void> }) {
  const ref = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(false)
  const loadingRef = useRef(false)

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingRef.current) {
          loadingRef.current = true
          setLoading(true)
          void loadMore().finally(() => {
            loadingRef.current = false
            setLoading(false)
          })
        }
      },
      { rootMargin: '160px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, loadMore])

  return (
    <div ref={ref} style={{ textAlign: 'center', padding: '12px 0 6px' }}>
      {hasMore ? (
        <button
          type="button"
          className="lg-btn lg-btn-ghost lg-btn-sm"
          disabled={loading}
          onClick={() => {
            if (loadingRef.current) return
            loadingRef.current = true
            setLoading(true)
            void loadMore().finally(() => {
              loadingRef.current = false
              setLoading(false)
            })
          }}
        >
          {loading ? '加载中…' : '加载更多'}
        </button>
      ) : (
        <span className="lg-hint lg-hint-light">没有更多了</span>
      )}
    </div>
  )
}

/**
 * 液态玻璃移动端列表容器：文档流下拉刷新 + 触底加载 + 骨架/错误/空态
 */
export function MobileListView<T>({
  items,
  renderItem,
  keyExtractor,
  isPending = false,
  isError = false,
  error,
  onRetry,
  hasMore = false,
  loadMore,
  onRefresh,
  emptyTitle = '暂无数据',
  emptyContent,
  header,
  footer,
  cardWrap = true,
}: MobileListViewProps<T>) {
  const content = (
    <div className="h5-list-view">
      {header}
      {isPending && !items.length ? (
        <Loading />
      ) : isError && !items.length ? (
        <Failure error={error} retry={onRetry} />
      ) : items.length ? (
        cardWrap ? (
          <div className="lg-card lg-card-tight">
            {items.map((item, index) => (
              <div key={keyExtractor(item, index)}>
                {index > 0 && <div className="lg-divider" />}
                {renderItem(item, index)}
              </div>
            ))}
          </div>
        ) : (
          <div>
            {items.map((item, index) => (
              <div key={keyExtractor(item, index)}>{renderItem(item, index)}</div>
            ))}
          </div>
        )
      ) : (
        <div className="lg-card">
          <Empty title={emptyTitle}>{emptyContent}</Empty>
        </div>
      )}

      {isError && items.length > 0 && <Failure error={error} retry={onRetry} />}

      {loadMore && items.length > 0 && <LoadMoreSentinel hasMore={hasMore && !isError} loadMore={loadMore} />}
      {footer}
    </div>
  )

  if (onRefresh) {
    return <PullRefresh onRefresh={onRefresh}>{content}</PullRefresh>
  }

  return content
}

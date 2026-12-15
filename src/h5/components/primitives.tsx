import type { ReactNode } from 'react'
import { errorText } from '@/api/errors'
import { Icon } from './Icon'

export function SectionHeading({ title, extra }: { title: ReactNode; extra?: ReactNode }) {
  return (
    <div className="lg-sec-head">
      <h2>{title}</h2>
      {extra}
    </div>
  )
}

export function Card({
  title,
  extra,
  children,
  className = '',
}: {
  title?: ReactNode
  extra?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`lg-card ${className}`.trim()}>
      {(title || extra) && (
        <div className="lg-sec-head">
          {title ? <h3>{title}</h3> : <span />}
          {extra}
        </div>
      )}
      {children}
    </section>
  )
}

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'plain'
export function StatusTag({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`lg-tag ${tone}`}>{children}</span>
}

export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode
  tone?: 'info' | 'warning' | 'danger' | 'success'
}) {
  return (
    <div className={`lg-notice lg-notice-${tone}`} role="status">
      <Icon name={tone === 'success' ? 'check' : 'alert'} size={17} />
      <div className="lg-grow">{children}</div>
    </div>
  )
}

export function Loading() {
  return (
    <div className="lg-card" role="status" aria-label="加载中">
      <div className="lg-skeleton" style={{ height: 18, width: '42%', marginBottom: 14 }} />
      <div className="lg-skeleton" style={{ height: 14, width: '100%', marginBottom: 10 }} />
      <div className="lg-skeleton" style={{ height: 14, width: '84%', marginBottom: 10 }} />
      <div className="lg-skeleton" style={{ height: 14, width: '64%' }} />
    </div>
  )
}

export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="lg-card lg-empty" role="alert">
      <div className="lg-empty-halo" style={{ color: 'var(--lg-red)' }}>
        <Icon name="alert" size={26} />
      </div>
      <div className="lg-empty-title">暂时无法加载</div>
      <div className="lg-empty-desc">{errorText(error)}</div>
      {retry && (
        <button type="button" className="lg-btn lg-btn-ghost lg-btn-sm" style={{ marginTop: 14 }} onClick={retry}>
          <Icon name="refresh" size={15} />
          重新加载
        </button>
      )}
    </div>
  )
}

export function Empty({
  title = '暂无数据',
  icon = 'search',
  children,
}: {
  title?: string
  icon?: string
  children?: ReactNode
}) {
  return (
    <div className="lg-empty">
      <div className="lg-empty-halo">
        <Icon name={icon} size={26} />
      </div>
      <div className="lg-empty-title">{title}</div>
      {children !== undefined && <div className="lg-empty-desc">{children}</div>}
    </div>
  )
}

export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="lg-dl">
      {items.map((item) => (
        <div key={item.label} className="lg-dl-row">
          <dt>{item.label}</dt>
          <dd>{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

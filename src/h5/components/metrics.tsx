import type { ReactNode } from 'react'
import { Link } from 'react-router'

export function StatRing({ value, label, color = '#0b6b4f' }: { value: number | null; label: string; color?: string }) {
  const pct = Math.min(100, Math.max(0, value ?? 0))
  const r = 30
  const c = 2 * Math.PI * r
  const dash = (pct / 100) * c
  return (
    <div
      style={{ position: 'relative', width: 76, height: 76 }}
      role="img"
      aria-label={`${label} ${value == null ? '未知' : `${value.toFixed(1)}%`}`}
    >
      <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(11,107,79,0.14)" strokeWidth="8" />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={`${dash} ${c}`}
          transform="rotate(-90 38 38)"
          strokeLinecap="round"
        />
      </svg>
      <div className="lg-donut-center">
        <strong style={{ fontSize: 13, color: 'var(--lg-green)' }}>
          {value == null ? '—' : `${value.toFixed(0)}%`}
        </strong>
        <small style={{ fontSize: 10, color: 'var(--lg-muted)' }}>{label}</small>
      </div>
    </div>
  )
}

export function MetricGrid({ items }: { items: { label: string; value: ReactNode; to: string }[] }) {
  return (
    <div className="lg-stat-blocks">
      {items.map((item) => (
        <Link key={item.label} to={item.to} className="lg-stat-block lg-press">
          <div className="lg-stat-num">{item.value}</div>
          <div className="lg-stat-lab">{item.label}</div>
        </Link>
      ))}
    </div>
  )
}

export function DistributionChart({
  items,
  total,
}: {
  items: { key: string; label: string; count: number; to: string; color: string }[]
  total: number
}) {
  const r = 52
  const c = 2 * Math.PI * r
  let offset = 0

  return (
    <div className="lg-donut-wrap">
      <div className="lg-donut-box">
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`设备总数 ${total} 台，按类型分布`}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="20" />
          {total > 0 &&
            items.map((item) => {
              const len = (item.count / total) * c
              const curOffset = offset
              offset += len
              return (
                <circle
                  key={item.key}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="20"
                  strokeDasharray={`${Math.max(len - 2, 1)} ${Math.max(c - len + 2, 0)}`}
                  strokeDashoffset={-curOffset}
                  transform="rotate(-90 70 70)"
                  strokeLinecap="round"
                />
              )
            })}
        </svg>
        <div className="lg-donut-center">
          <span style={{ fontSize: 11, color: 'var(--lg-muted)' }}>设备总数</span>
          <span style={{ fontSize: 24, fontWeight: 850, color: 'var(--lg-green)', lineHeight: 1.1 }}>
            {total}
            <small style={{ fontSize: 12, marginLeft: 2 }}>台</small>
          </span>
        </div>
      </div>

      <div className="lg-legend">
        {items.map((item) => {
          const pct = total ? Math.round((item.count / total) * 100) : 0
          return (
            <Link key={item.key} to={item.to} className="lg-legend-item">
              <span className="lg-legend-dot" style={{ background: item.color }} />
              <span className="lg-grow lg-ellipsis" style={{ fontWeight: 600, color: 'var(--lg-ink2)' }}>
                {item.label}
              </span>
              <span className="lg-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {item.count}台 · {pct}%
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

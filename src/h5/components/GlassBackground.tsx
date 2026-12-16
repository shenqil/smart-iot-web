import { isMiniProgram } from '@/shared/miniprogram'

export function GlassBackground() {
  const embedded = isMiniProgram()
  return (
    <div className={`lg-bg${embedded ? ' is-mp-embed' : ''}`} aria-hidden="true">
      <div className="lg-bg-veil" />
      <div className="lg-orb lg-orb-1" />
      <div className="lg-orb lg-orb-2" />
      <div className="lg-orb lg-orb-3" />
      <div className="lg-orb lg-orb-4" />
    </div>
  )
}

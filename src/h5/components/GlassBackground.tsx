export function GlassBackground() {
  return (
    <div className="lg-bg" aria-hidden="true">
      <div className="lg-orb lg-orb-1" />
      <div className="lg-orb lg-orb-2" />
      <div className="lg-orb lg-orb-3" />
      <div className="lg-orb lg-orb-4" />
      <svg className="lg-hills" viewBox="0 0 430 220" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 130 Q110 60 225 115 T430 95 V220 H0 Z" fill="rgba(6,80,58,.35)" />
        <path d="M0 175 Q140 115 270 160 T430 150 V220 H0 Z" fill="rgba(4,56,41,.45)" />
      </svg>
    </div>
  )
}

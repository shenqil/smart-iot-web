import type { ReactNode } from 'react'

export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const paths: Record<string, ReactNode> = {
    home: (
      <>
        <path d="M4 11.5 12 4l8 7.5" />
        <path d="M6 10v9h12v-9" />
        <path d="M10 19v-5h4v5" />
      </>
    ),
    devices: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="2.5" />
        <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
      </>
    ),
    alarms: (
      <>
        <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Z" />
        <path d="M10 21a2.2 2.2 0 0 0 4 0" />
      </>
    ),
    bell: (
      <>
        <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Z" />
        <path d="M10 21a2.2 2.2 0 0 0 4 0" />
      </>
    ),
    me: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20.5 20.5-4.6-4.6" />
      </>
    ),
    filter: (
      <>
        <path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1" />
        <circle cx="16" cy="7" r="2.2" />
        <circle cx="10" cy="12" r="2.2" />
        <circle cx="18" cy="17" r="2.2" />
      </>
    ),
    chevR: <path d="m9 5 7 7-7 7" />,
    chevL: <path d="m15 5-7 7 7 7" />,
    caret: <path d="m6 9 6 6 6-6" />,
    leaf: (
      <>
        <path d="M5 19C5 10 11 4.5 20 4c.5 9-5 15-14 15" />
        <path d="M5 19c2.5-5.5 6.5-9.5 11-12" />
      </>
    ),
    sprout: (
      <>
        <path d="M12 21v-8" />
        <path d="M12 13c0-4-3-6.5-8-6.5 0 5 3 7.5 8 6.5Z" />
        <path d="M12 11c0-4 3-6.5 8-6.5 0 5-3 7.5-8 6.5Z" />
      </>
    ),
    sensor: <path d="M3 12h4l2.5-6 4 12L16 12h5" />,
    activity: <path d="M3 12h4l2.5-6 4 12L16 12h5" />,
    relay: (
      <>
        <rect x="3.5" y="5" width="17" height="14" rx="3" />
        <path d="M7 10h6M16.5 10h.01M7 14.5h3M13.5 14.5H17" />
      </>
    ),
    camera: (
      <>
        <rect x="3" y="6.5" width="12.5" height="11" rx="2.5" />
        <path d="m15.5 10.5 5.5-3v9l-5.5-3" />
      </>
    ),
    chart: (
      <>
        <path d="M4 4v16h16" />
        <path d="m7.5 14.5 3.5-4 3 2.5 4.5-5.5" />
      </>
    ),
    compare: (
      <>
        <path d="M7 4v13M7 17l-3-3M7 17l3-3M17 20V7M17 7l-3 3M17 7l3 3" />
      </>
    ),
    map: (
      <>
        <path d="M12 21.5S5 15.6 5 9.8a7 7 0 0 1 14 0c0 5.8-7 11.7-7 11.7Z" />
        <circle cx="12" cy="9.8" r="2.6" />
      </>
    ),
    pin: (
      <>
        <path d="M12 21.5S5 15.6 5 9.8a7 7 0 0 1 14 0c0 5.8-7 11.7-7 11.7Z" />
        <circle cx="12" cy="9.8" r="2.6" />
      </>
    ),
    star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" />,
    starFill: (
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" fill="currentColor" />
    ),
    heart: <path d="M12 20.5C6 16.5 3 13.3 3 9.6A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 9 3.6c0 3.7-3 6.9-9 10.9Z" />,
    heartFill: (
      <path
        d="M12 20.5C6 16.5 3 13.3 3 9.6A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 9 3.6c0 3.7-3 6.9-9 10.9Z"
        fill="currentColor"
      />
    ),
    refresh: (
      <>
        <path d="M20 12a8 8 0 1 1-2.3-5.6" />
        <path d="M20 3.5V8h-4.5" />
      </>
    ),
    detail: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5.5" />
        <circle cx="12" cy="7.8" r=".6" fill="currentColor" />
      </>
    ),
    record: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <circle cx="4.8" cy="6" r="1" fill="currentColor" />
        <circle cx="4.8" cy="12" r="1" fill="currentColor" />
        <circle cx="4.8" cy="18" r="1" fill="currentColor" />
      </>
    ),
    edit: (
      <>
        <path d="M4 20h4.5L20 8.5a2.3 2.3 0 0 0-3.2-3.2L5.3 16.8Z" />
        <path d="m14.5 6.5 3 3" />
      </>
    ),
    switch: <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" />,
    building: (
      <>
        <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
        <path d="M9 8h2M13 8h2M9 12h2M13 12h2M10.5 20.5v-3h3v3" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        <circle cx="12" cy="15.2" r="1.4" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 5 5.5v5.7c0 4.6 3 7.7 7 9.3 4-1.6 7-4.7 7-9.3V5.5Z" />
        <path d="m9 11.5 2.2 2.2L15.5 9.5" />
      </>
    ),
    logout: (
      <>
        <path d="M14 4h3.5A1.5 1.5 0 0 1 19 5.5v13A1.5 1.5 0 0 1 17.5 20H14" />
        <path d="M4 12h11M11.5 7.5 16 12l-4.5 4.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
    history: (
      <>
        <path d="M4 5v5h5" />
        <path d="M4.5 10a8 8 0 1 1-.6 5" />
        <path d="M12 8v4.5l3 2" />
      </>
    ),
    alert: (
      <>
        <path d="M12 3.5 21.5 20h-19Z" />
        <path d="M12 10v4.5" />
        <circle cx="12" cy="17.3" r=".6" fill="currentColor" />
      </>
    ),
    eye: (
      <>
        <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M4 4l16 16" />
        <path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.7M6 8.5A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6" />
      </>
    ),
    phone: (
      <>
        <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
        <path d="M11 18.5h2" />
      </>
    ),
    close: <path d="M6 6 18 18M18 6 6 18" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
    online: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />,
    unknown: <circle cx="12" cy="12" r="5" />,
    offline: (
      <>
        <circle cx="12" cy="12" r="5" />
        <path d="m9 9 6 6" />
      </>
    ),
    check: <path d="m4.5 12.5 5 5L19.5 7" />,
    drop: <path d="M12 3.5c3.5 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.8 6-11Z" />,
    thermo: (
      <>
        <path d="M10 4a2 2 0 0 1 4 0v9.3a4.5 4.5 0 1 1-4 0Z" />
        <circle cx="12" cy="17.5" r="1.8" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19" />
      </>
    ),
    wind: <path d="M3 8h9.5a2.5 2.5 0 1 0-2.4-3.2M2.5 12.5H17a2.8 2.8 0 1 1-2.7 3.6M3 17h6" />,
    gauge: (
      <>
        <path d="M4 15a8 8 0 1 1 16 0" />
        <path d="M12 15l4.5-5" />
        <path d="M2.5 19h19" />
      </>
    ),
    zap: <path d="M13 2.5 4.5 13.5H11L9.5 21.5 19 10h-6.5Z" />,
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flex: 'none', display: 'block' }}
    >
      {paths[name] ?? paths.devices}
    </svg>
  )
}

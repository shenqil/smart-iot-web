import type { ReactNode } from 'react'

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    home: (
      <>
        <path d="m3 10 9-7 9 7v10H3Z" />
        <path d="M9 20v-7h6v7" />
      </>
    ),
    devices: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    alarms: (
      <>
        <path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Z" />
        <path d="M10 21h4" />
      </>
    ),
    me: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    sensor: (
      <>
        <path d="M4 12h4l2-7 4 14 2-7h4" />
        <rect x="2" y="2" width="20" height="20" rx="5" />
      </>
    ),
    relay: (
      <>
        <rect x="2" y="7" width="20" height="10" rx="5" />
        <circle cx="8" cy="12" r="3" />
      </>
    ),
    camera: (
      <>
        <rect x="2" y="6" width="14" height="12" rx="3" />
        <path d="m16 10 6-4v12l-6-4Z" />
      </>
    ),
    chart: (
      <>
        <path d="M3 3v18h18M7 15l4-6 4 3 5-8" />
      </>
    ),
    map: (
      <>
        <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16" />
      </>
    ),
    caret: <path d="m6 9 6 6 6-6" />,
    star: <path d="m12 3 2.6 5.4 6 .9-4.3 4.2 1 5.9L12 16.8 6.7 19.4l1-5.9L3.4 9.3l6-.9Z" />,
    starFill: <path d="m12 3 2.6 5.4 6 .9-4.3 4.2 1 5.9L12 16.8 6.7 19.4l1-5.9L3.4 9.3l6-.9Z" fill="currentColor" />,
    refresh: (
      <>
        <path d="M20 12a8 8 0 1 1-2.3-5.7" />
        <path d="M20 4v5h-5" />
      </>
    ),
    detail: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5" />
        <path d="M12 8h.01" />
      </>
    ),
    record: (
      <>
        <path d="M8 6h12M8 12h12M8 18h12" />
        <path d="M4 6h.01M4 12h.01M4 18h.01" />
      </>
    ),
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
      </>
    ),
    switch: (
      <>
        <path d="m16 3 4 4-4 4" />
        <path d="M20 7H4" />
        <path d="m8 21-4-4 4-4" />
        <path d="M4 17h16" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6l4 2" />
      </>
    ),
    compare: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M20 20V8" />
        <path d="M3 20h18" />
      </>
    ),
    close: <path d="M6 6 18 18M18 6 6 18" />,
    fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
    online: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />,
    unknown: <circle cx="12" cy="12" r="5" />,
    offline: (
      <>
        <circle cx="12" cy="12" r="5" />
        <path d="m9 9 6 6" />
      </>
    ),
    check: <path d="m5 12 5 5L20 7" />,
    filter: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
        <circle cx="8" cy="6" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="10" cy="18" r="2" />
      </>
    ),
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.devices}
    </svg>
  )
}

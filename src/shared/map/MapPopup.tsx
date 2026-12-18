import { Popup } from 'maplibre-gl'
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useOptionalMap } from './context'
import type { LngLat } from './types'

export interface MapPopupProps {
  /** 坐标：[经度, 纬度] (WGS84) */
  position: LngLat
  offset?: [number, number]
  closeButton?: boolean
  closeOnClick?: boolean
  className?: string
  onClose?: () => void
  children: ReactNode
}

/** 声明式 MapLibre 悬浮气泡 */
export function MapPopup({
  position: [lng, lat],
  offset = [0, -64],
  closeButton = false,
  closeOnClick = true,
  className = '',
  onClose,
  children,
}: MapPopupProps) {
  const map = useOptionalMap()
  const host = useMemo(() => (typeof document !== 'undefined' ? document.createElement('div') : null), [])
  const popupRef = useRef<Popup | null>(null)
  const emitClose = useEffectEvent(() => {
    onClose?.()
  })
  const [ox, oy] = offset

  // biome-ignore lint/correctness/useExhaustiveDependencies: 位置由下方 effect 增量更新，避免移动气泡时闪烁重建
  useEffect(() => {
    if (!map || !host) return
    const popup = new Popup({
      offset: [ox, oy],
      closeButton,
      closeOnClick,
      maxWidth: '320px',
      className: `siot-map-popup ${className}`.trim(),
    })
      .setLngLat([lng, lat])
      .setDOMContent(host)
      .addTo(map)
    popupRef.current = popup
    const handleClose = () => emitClose()
    popup.on('close', handleClose)
    return () => {
      popup.off('close', handleClose)
      popup.remove()
      popupRef.current = null
    }
  }, [map, host, closeButton, closeOnClick, className, ox, oy])

  useEffect(() => {
    popupRef.current?.setLngLat([lng, lat])
  }, [lng, lat])

  if (!map) return <>{children}</>
  return host ? createPortal(children, host) : null
}

import { Marker, Popup } from 'maplibre-gl'
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOptionalMap } from './context'
import { type MarkerDescriptor, syncMarkerElement } from './markers'
import type { LngLat } from './types'

export interface MapMarkerProps {
  /** 坐标：[经度, 纬度] (WGS84) */
  position: LngLat
  /** 图标描述符 (与 children 二选一) */
  icon?: MarkerDescriptor
  title?: string
  interactive?: boolean
  draggable?: boolean
  opacity?: number
  zIndex?: number
  onClick?: () => void
  onDragEnd?: (lng: number, lat: number) => void
  /** 点击标点时弹出的气泡内容 */
  popup?: ReactNode
  /** 自定义标点 DOM 子节点 (不传 icon 时使用，如空间要素名称标签) */
  children?: ReactNode
}

/** 声明式 MapLibre DOM 标点 */
export function MapMarker({
  position: [lng, lat],
  icon,
  title,
  interactive = true,
  draggable = false,
  opacity,
  zIndex = 0,
  onClick,
  onDragEnd,
  popup,
  children,
}: MapMarkerProps) {
  const map = useOptionalMap()
  const hasPopup = popup != null
  const hasClick = onClick != null
  const host = useMemo(() => (typeof document !== 'undefined' ? document.createElement('div') : null), [])
  const popupHost = useMemo(
    () => (hasPopup && typeof document !== 'undefined' ? document.createElement('div') : null),
    [hasPopup],
  )
  const [marker, setMarker] = useState<Marker | null>(null)
  const popupRef = useRef<Popup | null>(null)

  const handleClickEvent = useEffectEvent(() => {
    onClick?.()
  })
  const handleDragEndEvent = useEffectEvent((nextLng: number, nextLat: number) => {
    onDragEnd?.(nextLng, nextLat)
  })
  const hasClickEvent = useEffectEvent(() => Boolean(onClick))

  // biome-ignore lint/correctness/useExhaustiveDependencies: 坐标与可拖拽状态通过命令式 API 增量更新，避免重建标点丢失 Popup
  useEffect(() => {
    if (!map || !host) return
    const instance = new Marker({
      element: host,
      anchor: 'center',
      draggable,
      pitchAlignment: 'viewport',
      rotationAlignment: 'viewport',
    })
      .setLngLat([lng, lat])
      .addTo(map)
    setMarker(instance)

    const onDragEndInternal = () => {
      const pos = instance.getLngLat()
      handleDragEndEvent(pos.lng, pos.lat)
    }
    instance.on('dragend', onDragEndInternal)

    const onDomClick = (e: MouseEvent) => {
      // 存在 Popup 时必须放行冒泡，让 MapLibre Marker._onMapClick 正常触发 togglePopup()
      // GeoMap.onClick 已通过 target.closest('.maplibregl-marker, ...') 过滤穿透
      if (hasClickEvent() && !popupRef.current) e.stopPropagation()
      handleClickEvent()
    }
    const onDomKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        handleClickEvent()
        if (popupRef.current) instance.togglePopup()
      }
    }
    host.addEventListener('click', onDomClick)
    host.addEventListener('keydown', onDomKeyDown)

    return () => {
      host.removeEventListener('click', onDomClick)
      host.removeEventListener('keydown', onDomKeyDown)
      instance.off('dragend', onDragEndInternal)
      instance.remove()
      setMarker(null)
    }
  }, [map, host])

  useEffect(() => {
    marker?.setLngLat([lng, lat])
  }, [marker, lng, lat])

  useEffect(() => {
    marker?.setDraggable(draggable)
  }, [marker, draggable])

  useEffect(() => {
    if (!host) return
    host.style.zIndex = zIndex ? String(zIndex) : ''
    host.style.opacity = opacity == null ? '' : String(opacity)
    host.style.pointerEvents = interactive ? '' : 'none'
    if (icon) {
      syncMarkerElement(host, icon, {
        title,
        interactive: interactive && (hasClick || hasPopup || draggable),
      })
    }
  }, [host, icon, title, interactive, opacity, zIndex, hasClick, hasPopup, draggable])

  const popOx = icon?.popupOffset[0] ?? 0
  const popOy = icon?.popupOffset[1] ?? -56
  useEffect(() => {
    if (!map || !marker) return
    if (!popupHost) {
      marker.setPopup(null)
      popupRef.current?.remove()
      popupRef.current = null
      return
    }
    const p = new Popup({
      offset: [popOx, popOy],
      closeButton: true,
      closeOnClick: true,
      maxWidth: '300px',
      className: 'siot-map-popup',
    }).setDOMContent(popupHost)
    popupRef.current = p
    marker.setPopup(p)
    return () => {
      marker.setPopup(null)
      p.remove()
      popupRef.current = null
    }
  }, [map, marker, popupHost, popOx, popOy])

  if (!map) {
    return children || popup ? (
      <>
        {children}
        {popup}
      </>
    ) : null
  }

  return (
    <>
      {!icon && host && children ? createPortal(children, host) : null}
      {popupHost && popup ? createPortal(popup, popupHost) : null}
    </>
  )
}

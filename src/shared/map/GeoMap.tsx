import 'maplibre-gl/dist/maplibre-gl.css'
import { Map as MapLibreMap, type MapMouseEvent, NavigationControl } from 'maplibre-gl'
import { type ReactNode, type Ref, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { mapConfigSignature, useFrontendMapConfig, useSysConfig } from '@/stores/sysConfig'
import { hasInteractiveLayerHit, MapContext } from './context'
import { roundCoord } from './geometry'
import { round1, type SpatialCamera } from './spatial'
import {
  buildMapStyle,
  ensureMapLibreRuntime,
  pickAvailableLayer,
  resolveBaseLayers,
  syncBaseLayerVisibility,
  whenStyleReady,
} from './style'
import {
  type BaseLayerKind,
  CHINA_CENTER,
  DEFAULT_25D_PITCH,
  type LngLat,
  MAX_MAP_ZOOM,
  type MapInstance,
} from './types'

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return
  if (typeof ref === 'function') {
    ref(value as T)
  } else {
    ;(ref as { current: T | null }).current = value
  }
}

export interface GeoMapProps {
  /** 初始地图中心：[经度, 纬度] (WGS84) */
  center?: LngLat
  zoom?: number
  /** 受控俯仰角 (0° 为 2D 俯视，45°~60° 为 2.5D 立体视角；不传时由用户手势或命令式 API 自由控制) */
  pitch?: number
  /** 仅用于初始化的默认俯仰角 (不传 pitch 时生效，后续变更不强制覆盖用户或相机视角) */
  defaultPitch?: number
  /** 初始旋转方位角 */
  bearing?: number
  /** 锁定在 0° 正射俯视 (例如正在绘制多边形顶点时禁用倾斜旋转) */
  lock2D?: boolean
  /** 2D 模式下是否允许双指倾斜手势 (H5 设为 false，避免微信 WebView 双指缩放误触发倾斜) */
  touchPitchIn2D?: boolean
  height?: number | string
  /** 默认底图：影像或矢量 (未传时遵循系统配置 frontend.map.defaultLayer) */
  defaultLayer?: BaseLayerKind
  /** 受控底图 (隐藏内置切换栏，由外部按钮切换) */
  layer?: BaseLayerKind
  /** 右上角的矢量 / 影像 / 注记 / 2.5D 工具栏，默认在非受控 layer 时显示 */
  showLayerControl?: boolean
  zoomControl?: boolean
  /** 缩放到该级别及以上时设备标点常驻显示名称 */
  labelZoom?: number
  /** screen：大屏暗色无圆角风格 */
  variant?: 'default' | 'screen'
  className?: string
  mapRef?: Ref<MapInstance>
  onClick?: (lng: number, lat: number) => void
  /** 用户手势或按钮改变俯仰角时回调，用于外部 2.5D 按钮双向同步 */
  onPitchChange?: (pitch: number) => void
  /** 相机移动结束后回调当前视角快照 */
  onCameraChange?: (camera: SpatialCamera) => void
  children?: ReactNode
}

/**
 * 跨端 MapLibre GL 2.5D 地图容器 (PC / 大屏 / H5 共用)：
 * - 坐标系全链路统一 [经度, 纬度] (WGS84)
 * - 解耦天地图 Key 与自定义瓦片源，任一可用即渲染，系统配置变更后自动热重建
 * - 支持 0°~65° 俯仰倾斜与 360° 旋转、俯仰角双向同步、超分层级自动淡出栅格文字注记
 */
export function GeoMap({
  center = CHINA_CENTER,
  zoom = 4,
  pitch,
  defaultPitch = 0,
  bearing = 0,
  lock2D = false,
  touchPitchIn2D = true,
  height = 400,
  defaultLayer,
  layer,
  showLayerControl = layer == null,
  zoomControl = true,
  labelZoom = 15,
  variant = 'default',
  className = '',
  mapRef,
  onClick,
  onPitchChange,
  onCameraChange,
  children,
}: GeoMapProps) {
  const mapConfig = useFrontendMapConfig()
  const status = useSysConfig((s) => s.status)
  const screen = variant === 'screen'

  const resolved = useMemo(() => resolveBaseLayers(mapConfig), [mapConfig])
  const configSig = mapConfigSignature(mapConfig)

  const [innerLayer, setInnerLayer] = useState<BaseLayerKind>(() =>
    pickAvailableLayer(defaultLayer ?? mapConfig.defaultLayer, resolved),
  )
  const [showLabels, setShowLabels] = useState(true)
  const [is3D, setIs3D] = useState((pitch ?? defaultPitch) >= 15 && !lock2D)
  const [map, setMap] = useState<MapLibreMap | null>(null)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const lastPitchPropRef = useRef<number | undefined>(pitch)
  const prevLock2DRef = useRef(lock2D)

  const activeLayer = pickAvailableLayer(layer ?? innerLayer, resolved)
  const hasLabels =
    activeLayer === 'img' ? Boolean(resolved.img?.labelTiles.length) : Boolean(resolved.vec?.labelTiles.length)

  const emitClick = useEffectEvent((lng: number, lat: number) => {
    onClick?.(lng, lat)
  })
  const emitPitch = useEffectEvent((nextPitch: number) => {
    onPitchChange?.(nextPitch)
  })
  const emitCamera = useEffectEvent((cam: SpatialCamera) => {
    onCameraChange?.(cam)
  })
  const bindExternalRef = useEffectEvent((instance: MapInstance | null) => {
    assignRef(mapRef, instance)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: 地图实例仅随系统地图配置指纹或样式主题重建，其余属性命令式同步
  useEffect(() => {
    const el = containerRef.current
    if (!resolved.hasAny || !el) return
    ensureMapLibreRuntime()

    const initialPitch = lock2D ? 0 : (pitch ?? defaultPitch)
    const allowTouchPitch = !lock2D && (touchPitchIn2D || initialPitch >= 15)

    const instance = new MapLibreMap({
      container: el,
      style: buildMapStyle({
        mapConfig,
        activeLayer,
        showLabels,
        variant,
      }),
      center,
      zoom,
      pitch: initialPitch,
      bearing: lock2D ? 0 : bearing,
      minZoom: 2,
      maxZoom: Math.min(MAX_MAP_ZOOM, mapConfig.maxZoom || MAX_MAP_ZOOM),
      maxPitch: lock2D ? 0 : 65,
      attributionControl: false,
      pitchWithRotate: !lock2D,
      dragRotate: !lock2D,
      touchPitch: allowTouchPitch,
    })

    if (zoomControl) {
      instance.addControl(
        new NavigationControl({ showCompass: true, showZoom: true, visualizePitch: true }),
        'bottom-right',
      )
    }

    const syncPitchFlag = () => {
      const currentPitch = round1(instance.getPitch())
      setIs3D(currentPitch >= 15)
      emitPitch(currentPitch)
    }
    syncPitchFlag()
    instance.on('pitchend', syncPitchFlag)

    const onMoveEnd = () => {
      const c = instance.getCenter()
      emitCamera({
        center: [roundCoord(c.lng), roundCoord(c.lat)],
        zoom: round1(instance.getZoom()),
        pitch: round1(instance.getPitch()),
        bearing: round1(instance.getBearing()),
      })
    }
    instance.on('moveend', onMoveEnd)

    const onMapClick = (e: MapMouseEvent) => {
      const target = e.originalEvent?.target
      if (
        target instanceof Element &&
        target.closest('.maplibregl-marker, .maplibregl-popup, .maplibregl-ctrl, .siot-map-ctrl')
      ) {
        return
      }
      // 命中可交互 WebGL 图层 (如 SpatialLayer 3D 体块) 时跳过空白点击，由图层自身处理
      if (hasInteractiveLayerHit(instance, e.point)) return
      emitClick(e.lngLat.lng, e.lngLat.lat)
    }
    instance.on('click', onMapClick)

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)

    lastPitchPropRef.current = pitch
    prevLock2DRef.current = lock2D
    setMap(instance)
    bindExternalRef(instance)

    return () => {
      ro.disconnect()
      bindExternalRef(null)
      setMap(null)
      instance.remove()
    }
  }, [configSig, variant])

  useEffect(() => {
    if (!map) return
    return whenStyleReady(map, () => syncBaseLayerVisibility(map, activeLayer, showLabels))
  }, [map, activeLayer, showLabels])

  useEffect(() => {
    if (!map) return
    const el = map.getContainer()
    const sync = () => el.classList.toggle('siot-labels', map.getZoom() >= labelZoom)
    sync()
    map.on('zoom', sync)
    return () => {
      map.off('zoom', sync)
    }
  }, [map, labelZoom])

  // 统一协调 lock2D 与受控 pitch 同步，解决第二次进入 2.5D 预览失效与 setMaxPitch 抢先锁死问题
  useEffect(() => {
    if (!map) return
    const wasLocked = prevLock2DRef.current
    prevLock2DRef.current = lock2D

    if (lock2D) {
      map.dragRotate.disable()
      map.touchZoomRotate.disableRotation()
      map.touchPitch.disable()
      lastPitchPropRef.current = 0
      setIs3D(false)
      if (map.getPitch() !== 0 || map.getBearing() !== 0) {
        map.jumpTo({ pitch: 0, bearing: 0 })
      }
      map.setMaxPitch(0)
      emitPitch(0)
      return
    }

    map.setMaxPitch(65)
    map.dragRotate.enable()
    map.touchZoomRotate.enableRotation()
    if (touchPitchIn2D || is3D) map.touchPitch.enable()
    else map.touchPitch.disable()

    if (pitch !== undefined && (wasLocked || lastPitchPropRef.current !== pitch)) {
      lastPitchPropRef.current = pitch
      if (Math.abs(map.getPitch() - pitch) > 0.5) {
        map.easeTo({ pitch, duration: 380 })
      }
    }
  }, [map, lock2D, pitch, touchPitchIn2D, is3D])

  if (!resolved.hasAny) {
    return (
      <div
        style={{ height }}
        className={`flex items-center justify-center px-6 text-center text-sm ${
          screen
            ? 'bg-[#0b1a2a] text-white/60'
            : 'rounded-md border border-line border-dashed bg-layout text-fg-secondary'
        } ${className}`}
      >
        {status === 'error'
          ? '前端系统配置加载失败，地图不可用 (刷新页面重试)，可直接输入经纬度。'
          : '未配置地图瓦片源或天地图 Key (平台管理 › 系统配置 › frontend 的 map.tiandituKey 或 map.imagery / map.vector)，地图不可用。'}
      </div>
    )
  }

  const toggle3D = () => {
    if (!map || lock2D) return
    const target = map.getPitch() >= 15 ? 0 : DEFAULT_25D_PITCH
    map.easeTo({ pitch: target, duration: 400 })
  }

  const hasBothLayers = Boolean(resolved.vec && resolved.img)

  return (
    <div style={{ height }} className={`siot-map-wrap ${screen ? 'is-screen' : 'rounded-md'} ${className}`}>
      <div ref={containerRef} className="siot-map-canvas" />
      {showLayerControl && (
        <div className="siot-map-ctrl" role="toolbar" aria-label="地图视图控制">
          {hasBothLayers && (
            <>
              <button
                type="button"
                className={`siot-map-ctrl__btn ${activeLayer === 'vec' ? 'is-active' : ''}`}
                aria-pressed={activeLayer === 'vec'}
                onClick={() => setInnerLayer('vec')}
              >
                矢量
              </button>
              <button
                type="button"
                className={`siot-map-ctrl__btn ${activeLayer === 'img' ? 'is-active' : ''}`}
                aria-pressed={activeLayer === 'img'}
                onClick={() => setInnerLayer('img')}
              >
                影像
              </button>
            </>
          )}
          {hasLabels && (
            <>
              {hasBothLayers && <span className="siot-map-ctrl__sep" />}
              <button
                type="button"
                className={`siot-map-ctrl__btn ${showLabels ? 'is-active' : ''}`}
                aria-pressed={showLabels}
                onClick={() => setShowLabels((v) => !v)}
              >
                注记
              </button>
            </>
          )}
          {!lock2D && (
            <>
              {(hasBothLayers || hasLabels) && <span className="siot-map-ctrl__sep" />}
              <button
                type="button"
                className={`siot-map-ctrl__btn ${is3D ? 'is-active' : ''}`}
                aria-pressed={is3D}
                title="切换 2D 俯视 / 2.5D 立体倾斜视角 (也可按住右键拖拽旋转倾斜)"
                onClick={toggle3D}
              >
                2.5D
              </button>
            </>
          )}
        </div>
      )}
      {map && <MapContext.Provider value={map}>{children}</MapContext.Provider>}
    </div>
  )
}

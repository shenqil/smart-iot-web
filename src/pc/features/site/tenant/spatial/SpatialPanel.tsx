import {
  AimOutlined,
  BorderOutlined,
  CameraOutlined,
  CloseOutlined,
  DeleteOutlined,
  DownloadOutlined,
  DragOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  HighlightOutlined,
  NodeIndexOutlined,
  RedoOutlined,
  UndoOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import {
  CHINA_CENTER,
  clampSpatialBaseHeight,
  clampSpatialHeight,
  DEFAULT_25D_PITCH,
  deviceGlyphKind,
  deviceMarkerIcon,
  deviceMarkerTitle,
  exportSpatialGeoJson,
  featureRings,
  formatArea,
  GeoMap,
  type MapInstance,
  MapMarker,
  parseImportedGeoJson,
  polygonAreaSqMeters,
  round1,
  roundCoord,
  SPATIAL_COLORS,
  SPATIAL_PALETTE,
  type SpatialCamera,
  type SpatialColorKey,
  type SpatialFeature,
  type SpatialKind,
  SpatialLayer,
  type SpatialOverlay,
  spatialFeaturesCoords,
  spatialSceneSignature,
  useMap,
} from '@shared/map'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Empty, Input, InputNumber, Segmented, Spin, Switch, Tooltip } from 'antd'
import { type ChangeEvent, type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { fetchAllPages } from '@/api/page'
import { notify } from '@/app/notify'
import { handleGlobalError } from '@/app/queryClient'
import { useDeviceTypes } from '@/features/dict/api'
import { useCompanyId } from '@/hooks/session'
import { invalidateTenant } from '@/lib/tenant'
import { type SiteDetail, type SiteDevice, tenantSiteApi, tenantSiteKeys, tenantSiteSpatialQuery } from '../api'
import { changedDeviceLocations, defaultMeta, type LngLat, lngLatOf, normalizeFeatures } from './model'
import { type DrawTool, fitCoords, SpatialEditor, type SpatialEditorHandle } from './SpatialEditor'

/** 页签栏右侧的保存按钮，由园区详情页渲染 */
export interface SpatialChrome {
  savedCount: number
  dirty: boolean
  saving: boolean
  canSave: boolean
  saveLabel: string
  save: () => void
}

type Mode = 'zone' | 'device'

const MAX_HISTORY = 30

/**
 * 园区 2.5D 空间沙盘工作台：
 * - 读写独立后端接口 GET/PUT /api/v1/tenant/sites/{id}/spatial (标准 GeoJSON Feature[] + 默认展示视角 camera)
 * - 设备落点/清空走原子批量接口 PUT /api/v1/tenant/sites/{id}/device-locations
 * - 支持所见即所得着色、草稿态一键 2.5D 预览、设默认视角、设备参照叠加、Undo/Redo 与 GeoJSON 导入导出
 */
export function SpatialPanel({
  site,
  onChrome,
}: {
  site: SiteDetail
  onChrome?: (chrome: SpatialChrome | null) => void
}) {
  const cid = useCompanyId()
  const qc = useQueryClient()
  const editorRef = useRef<SpatialEditorHandle>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const mapRef = useRef<MapInstance | null>(null)

  const spatialQ = useQuery(tenantSiteSpatialQuery(cid, site.id))

  const [features, setFeatures] = useState<SpatialFeature[]>([])
  const [camera, setCamera] = useState<SpatialCamera | undefined>(undefined)
  const [baseline, setBaseline] = useState('')
  const [savedCount, setSavedCount] = useState(site.spatialCount)
  const [hydratedKey, setHydratedKey] = useState('')

  // Undo / Redo 栈 (存放 SpatialFeature[] 快照)
  const [past, setPast] = useState<SpatialFeature[][]>([])
  const [future, setFuture] = useState<SpatialFeature[][]>([])

  const [mode, setMode] = useState<Mode>('zone')
  const [preview3D, setPreview3D] = useState(false)
  const [showRefDevices, setShowRefDevices] = useState(true)
  const [tool, setTool] = useState<DrawTool>('rectangle')
  const [newKind, setNewKind] = useState<SpatialKind>('fence')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)
  const [positions, setPositions] = useState<Map<string, LngLat | null>>(new Map())
  const [saving, setSaving] = useState(false)
  const lastCoalescedEditRef = useRef<string | null>(null)

  const currentSig = spatialSceneSignature({
    camera,
    overlay: spatialQ.data?.overlay,
    features,
  })
  const zoneDirty = Boolean(hydratedKey) && currentSig !== baseline

  // 从后端加载空间沙盘数据后初始化草稿；后台刷新时若用户有未保存修改不覆盖草稿，未修改时同步刷新 2D 画布
  const remoteKey = spatialQ.data
    ? `${spatialQ.data.siteId}|${spatialQ.data.updatedAt ?? ''}|${spatialSceneSignature({
        camera: spatialQ.data.camera,
        overlay: spatialQ.data.overlay,
        features: spatialQ.data.features,
      })}`
    : ''

  useEffect(() => {
    if (!spatialQ.data || !remoteKey || remoteKey === hydratedKey) return
    if (hydratedKey && zoneDirty) return
    const nextFeatures = spatialQ.data.features ?? []
    const nextCamera = spatialQ.data.camera
    setFeatures(nextFeatures)
    setCamera(nextCamera)
    setBaseline(
      spatialSceneSignature({
        camera: nextCamera,
        overlay: spatialQ.data.overlay,
        features: nextFeatures,
      }),
    )
    setSavedCount(nextFeatures.length)
    setPast([])
    setFuture([])
    lastCoalescedEditRef.current = null
    if (hydratedKey) editorRef.current?.replaceAll(nextFeatures)
    setHydratedKey(remoteKey)
  }, [spatialQ.data, remoteKey, hydratedKey, zoneDirty])

  const devices = useQuery({
    queryKey: [...tenantSiteKeys.devices(cid, site.id), 'map'],
    queryFn: () =>
      fetchAllPages((page, pageSize) => tenantSiteApi(cid).devices(site.id, { page, pageSize, sort: 'name' })),
    enabled: mode === 'device' || showRefDevices,
  })

  // 直接从服务端设备列表派生基线，避免渲染期读 ref 导致初始进入即误报 dirty
  const originals = useMemo(
    () => new Map((devices.data ?? []).map((device) => [device.deviceSn, lngLatOf(device)])),
    [devices.data],
  )

  const draft = useMemo(() => {
    const next = new Map<string, LngLat | null>()
    for (const device of devices.data ?? []) {
      next.set(
        device.deviceSn,
        positions.has(device.deviceSn) ? (positions.get(device.deviceSn) ?? null) : lngLatOf(device),
      )
    }
    return next
  }, [devices.data, positions])

  const deviceChanges = useMemo(() => changedDeviceLocations(originals, draft), [originals, draft])
  const changedIds = useMemo(() => new Set(deviceChanges.map((item) => item.deviceSn)), [deviceChanges])
  const dirty = zoneDirty || deviceChanges.length > 0

  const pushHistory = (prev: SpatialFeature[]) => {
    setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), prev])
    setFuture([])
  }

  const applyFeatures = (
    next: SpatialFeature[],
    commitHistory: boolean,
    syncCanvas = false,
    historyBase?: SpatialFeature[],
  ) => {
    if (commitHistory) {
      lastCoalescedEditRef.current = null
      pushHistory(historyBase ?? features)
    }
    setFeatures(next)
    if (syncCanvas) editorRef.current?.replaceAll(next)
  }

  const undo = () => {
    if (!past.length) return
    lastCoalescedEditRef.current = null
    const previous = past[past.length - 1]
    setPast((stack) => stack.slice(0, -1))
    setFuture((stack) => [features, ...stack.slice(0, MAX_HISTORY - 1)])
    setFeatures(previous)
    setSelectedId(null)
    editorRef.current?.replaceAll(previous)
  }

  const redo = () => {
    if (!future.length) return
    lastCoalescedEditRef.current = null
    const next = future[0]
    setFuture((stack) => stack.slice(1))
    setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), features])
    setFeatures(next)
    setSelectedId(null)
    editorRef.current?.replaceAll(next)
  }

  const removeFeature = (id: string) => {
    lastCoalescedEditRef.current = null
    pushHistory(features)
    editorRef.current?.remove(id)
    setFeatures((prev) => prev.filter((f) => f.id !== id))
    setSelectedId((cur) => (cur === id ? null : cur))
  }

  const patchFeatureProps = (id: string, patch: Partial<SpatialFeature['properties']>, coalesceKey?: string) => {
    if (coalesceKey) {
      if (lastCoalescedEditRef.current !== coalesceKey) {
        pushHistory(features)
        lastCoalescedEditRef.current = coalesceKey
      }
    } else {
      lastCoalescedEditRef.current = null
      pushHistory(features)
    }
    setFeatures((prev) => prev.map((f) => (f.id === id ? { ...f, properties: { ...f.properties, ...patch } } : f)))
  }

  const saveSpatial = async () => {
    const normalized = normalizeFeatures(features)
    setSaving(true)
    try {
      const saved = await tenantSiteApi(cid).saveSpatial(site.id, {
        camera,
        overlay: spatialQ.data?.overlay,
        features: normalized,
      })
      const nextSig = spatialSceneSignature({
        camera: saved.camera,
        overlay: saved.overlay,
        features: saved.features,
      })
      qc.setQueryData(tenantSiteKeys.spatial(cid, site.id), saved)
      qc.setQueryData(tenantSiteKeys.detail(cid, site.id), (current: SiteDetail | undefined) =>
        current ? { ...current, spatialCount: saved.features.length } : current,
      )
      setFeatures(saved.features)
      setCamera(saved.camera)
      setBaseline(nextSig)
      setSavedCount(saved.features.length)
      setHydratedKey(`${saved.siteId}|${saved.updatedAt ?? ''}|${nextSig}`)
      setPast([])
      setFuture([])
      notify.success(saved.features.length ? '空间沙盘已保存' : '空间沙盘已清空')
      invalidateTenant(qc, cid, 'sites')
    } catch (error) {
      handleGlobalError(error)
    } finally {
      setSaving(false)
    }
  }

  const setDevicePosition = (sn: string, nextPos: LngLat | null) => {
    setPlacingId(null)
    setPositions((prev) => {
      const next = new Map(prev)
      next.set(sn, nextPos)
      return next
    })
  }

  const saveDevices = async () => {
    if (!deviceChanges.length) return
    setSaving(true)
    const api = tenantSiteApi(cid)
    const savedMap = new Map<string, LngLat | null>()
    try {
      const CHUNK_SIZE = 200
      for (let i = 0; i < deviceChanges.length; i += CHUNK_SIZE) {
        const chunk = deviceChanges.slice(i, i + CHUNK_SIZE)
        await api.updateDeviceLocations(site.id, chunk)
        for (const item of chunk) {
          savedMap.set(
            item.deviceSn,
            item.longitude != null && item.latitude != null ? [item.longitude, item.latitude] : null,
          )
        }
      }
      qc.setQueryData([...tenantSiteKeys.devices(cid, site.id), 'map'], (current: SiteDevice[] | undefined) =>
        current?.map((d) => {
          if (!savedMap.has(d.deviceSn)) return d
          const nextLoc = savedMap.get(d.deviceSn) ?? null
          return { ...d, longitude: nextLoc ? nextLoc[0] : null, latitude: nextLoc ? nextLoc[1] : null }
        }),
      )
      setPositions(new Map())
      notify.success(deviceChanges.length === 1 ? '设备坐标已保存' : `已批量保存 ${deviceChanges.length} 台设备坐标`)
      invalidateTenant(qc, cid, 'sites', 'devices')
    } catch (error) {
      if (savedMap.size > 0) {
        qc.setQueryData([...tenantSiteKeys.devices(cid, site.id), 'map'], (current: SiteDevice[] | undefined) =>
          current?.map((d) => {
            if (!savedMap.has(d.deviceSn)) return d
            const nextLoc = savedMap.get(d.deviceSn) ?? null
            return { ...d, longitude: nextLoc ? nextLoc[0] : null, latitude: nextLoc ? nextLoc[1] : null }
          }),
        )
        setPositions((prev) => {
          const next = new Map(prev)
          for (const sn of savedMap.keys()) next.delete(sn)
          return next
        })
      }
      handleGlobalError(error)
    } finally {
      setSaving(false)
    }
  }

  const handleSave = useEffectEvent(() => {
    if (mode === 'zone') void saveSpatial()
    else void saveDevices()
  })

  useEffect(() => {
    onChrome?.({
      savedCount,
      dirty,
      saving,
      canSave: mode === 'zone' ? zoneDirty : deviceChanges.length > 0,
      saveLabel:
        mode === 'zone' ? '保存空间' : deviceChanges.length ? `保存位置 (${deviceChanges.length})` : '保存位置',
      save: () => handleSave(),
    })
  }, [onChrome, savedCount, dirty, saving, mode, zoneDirty, deviceChanges.length])
  useEffect(() => () => onChrome?.(null), [onChrome])

  // 键盘快捷键：Delete 删除选中要素，Esc 取消绘制，Ctrl/Cmd+Z 撤销，Ctrl/Cmd+Shift+Z / Ctrl+Y 重做
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (mode !== 'zone' || preview3D) return
    const target = e.target
    if (
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault()
      redo()
      return
    }
    if (e.key === 'Escape') {
      editorRef.current?.cancelDraw()
      setSelectedId(null)
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
      e.preventDefault()
      removeFeature(selectedId)
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    notify.modal()?.confirm({
      title: '放弃未保存的修改？',
      okText: '放弃并离开',
      okButtonProps: { danger: true },
      cancelText: '继续编辑',
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    })
  }, [blocker])
  useEffect(() => {
    if (!dirty) return
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirty])

  const captureCamera = () => {
    const map = mapRef.current
    if (!map) return
    const c = map.getCenter()
    const nextCam: SpatialCamera = {
      center: [roundCoord(c.lng), roundCoord(c.lat)],
      zoom: round1(Math.min(22, Math.max(0, map.getZoom()))),
      pitch: round1(Math.min(65, Math.max(0, map.getPitch()))),
      bearing: round1(Math.min(180, Math.max(-180, map.getBearing()))),
    }
    setCamera(nextCam)
    notify.success('已记录当前视角为园区默认展示视角，点击「保存空间」后生效')
  }

  const handleExport = () => {
    const content = exportSpatialGeoJson({ camera, features: normalizeFeatures(features) })
    const blob = new Blob([content], { type: 'application/geo+json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${site.name || `site-${site.id}`}-spatial.geojson`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const existingIds = new Set(features.map((f) => f.id))
      const existingNames = new Set(features.map((f) => f.properties.name.trim()).filter(Boolean))
      const res = parseImportedGeoJson(text, existingIds, existingNames)
      if (!res.features.length) {
        notify.warning('未在文件中找到可导入的 Polygon / MultiPolygon 要素')
        return
      }
      const next = [...features, ...res.features]
      applyFeatures(next, true, true)
      if (res.camera && !camera) setCamera(res.camera)
      const map = mapRef.current
      if (map) fitCoords(map, spatialFeaturesCoords(res.features))
      const hints: string[] = [`已导入 ${res.features.length} 个要素`]
      if (res.skipped > 0) hints.push(`跳过 ${res.skipped} 个非多边形要素`)
      if (res.truncated > 0) hints.push(`超出上限截断 ${res.truncated} 个`)
      notify.success(hints.join('，'))
    } catch (err) {
      notify.error(err instanceof Error ? err.message : '导入 GeoJSON 失败')
    }
  }

  const located = site.longitude != null && site.latitude != null
  const unlocated = (devices.data ?? []).filter((device) => draft.get(device.deviceSn) == null)
  const placed = (devices.data ?? []).filter((device) => draft.get(device.deviceSn) != null)
  const editing2D = mode === 'zone' && !preview3D

  if (spatialQ.isPending) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spin description="加载园区空间沙盘…" />
      </div>
    )
  }
  if (spatialQ.isError) {
    return (
      <Alert
        type="error"
        showIcon
        title="空间沙盘加载失败"
        description={spatialQ.error instanceof Error ? spatialQ.error.message : '请稍后重试'}
        action={
          <Button size="small" onClick={() => void spatialQ.refetch()}>
            重试
          </Button>
        }
      />
    )
  }

  return (
    <div className="layout-fill grid h-full min-h-0 grid-cols-[340px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3">
      <aside className="flex h-full min-h-0 flex-col gap-2.5 overflow-hidden rounded-lg border border-line bg-container p-3">
        <Segmented
          block
          value={mode}
          onChange={(value) => {
            setMode(value as Mode)
            setPlacingId(null)
          }}
          options={[
            { label: '编辑空间', value: 'zone', icon: <HighlightOutlined /> },
            { label: '调整设备', value: 'device', icon: <AimOutlined /> },
          ]}
        />

        {mode === 'zone' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <Segmented
                size="small"
                value={preview3D ? '3d' : '2d'}
                onChange={(v) => setPreview3D(v === '3d')}
                options={[
                  { label: '2D 绘制', value: '2d' },
                  { label: '2.5D 预览', value: '3d', icon: <EyeOutlined /> },
                ]}
              />
              <div className="flex items-center gap-1">
                <Tooltip title="撤销 (Ctrl+Z)">
                  <Button
                    size="small"
                    type="text"
                    icon={<UndoOutlined />}
                    disabled={!past.length || preview3D}
                    onClick={undo}
                  />
                </Tooltip>
                <Tooltip title="重做 (Ctrl+Shift+Z)">
                  <Button
                    size="small"
                    type="text"
                    icon={<RedoOutlined />}
                    disabled={!future.length || preview3D}
                    onClick={redo}
                  />
                </Tooltip>
                <Tooltip title="导入 GeoJSON">
                  <Button
                    size="small"
                    type="text"
                    icon={<UploadOutlined />}
                    onClick={() => fileInputRef.current?.click()}
                  />
                </Tooltip>
                <Tooltip title="导出 GeoJSON">
                  <Button
                    size="small"
                    type="text"
                    icon={<DownloadOutlined />}
                    disabled={!features.length}
                    onClick={handleExport}
                  />
                </Tooltip>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".geojson,.json,application/geo+json,application/json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </div>
            </div>

            {!preview3D ? (
              <>
                <Segmented
                  block
                  size="small"
                  value={newKind}
                  onChange={(value) => setNewKind(value as SpatialKind)}
                  options={[
                    { label: '电子围栏', value: 'fence' },
                    { label: '立体建筑', value: 'building' },
                    { label: '地面分区', value: 'area' },
                  ]}
                />
                <Segmented
                  block
                  size="small"
                  value={tool}
                  onChange={(value) => setTool(value as DrawTool)}
                  options={[
                    { label: '矩形', value: 'rectangle', icon: <BorderOutlined /> },
                    { label: '多边形', value: 'polygon', icon: <NodeIndexOutlined /> },
                    { label: '调整', value: 'select', icon: <DragOutlined /> },
                  ]}
                />
                <div className="flex items-center justify-between text-fg-secondary text-xs">
                  <span>叠加设备点作参照</span>
                  <Switch size="small" checked={showRefDevices} onChange={setShowRefDevices} />
                </div>
              </>
            ) : (
              <div className="space-y-2 rounded-md border border-line bg-layout p-2.5 text-xs">
                <div className="text-fg-secondary">
                  当前为草稿实时 2.5D 预览 (无需先保存)。按住右键拖拽旋转/倾斜至最佳构图后，可设为园区默认展示视角。
                </div>
                <div className="flex items-center gap-2">
                  <Button size="small" type="primary" icon={<CameraOutlined />} onClick={captureCamera}>
                    设为默认视角
                  </Button>
                  {camera && (
                    <Button size="small" onClick={() => setCamera(undefined)}>
                      清除默认视角
                    </Button>
                  )}
                </div>
                {camera && (
                  <div className="font-mono text-[11px] text-fg-tertiary">
                    默认视角：缩放 {camera.zoom} · 倾角 {camera.pitch}° · 方位 {camera.bearing}°
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {mode === 'zone' ? (
            <ZoneList
              features={features}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id)
                if (!preview3D) editorRef.current?.select(id)
              }}
              onPatch={patchFeatureProps}
              onNameBlur={() => {
                lastCoalescedEditRef.current = null
              }}
              onRemove={removeFeature}
            />
          ) : (
            <DeviceList
              loading={devices.isLoading}
              error={devices.error}
              unlocated={unlocated}
              placed={placed}
              changedIds={changedIds}
              placingId={placingId}
              zoneDirty={zoneDirty}
              onPlace={setPlacingId}
              onClear={(sn) => setDevicePosition(sn, null)}
            />
          )}
        </div>
      </aside>

      <div className="h-full min-h-0">
        <GeoMap
          mapRef={mapRef}
          height="100%"
          className={`h-full ${placingId != null ? 'cursor-crosshair' : ''}`}
          center={
            (camera?.center as LngLat | undefined) ??
            (located ? [site.longitude ?? 0, site.latitude ?? 0] : CHINA_CENTER)
          }
          zoom={camera?.zoom ?? (located ? 17 : 4)}
          pitch={editing2D ? 0 : (camera?.pitch ?? DEFAULT_25D_PITCH)}
          bearing={editing2D ? 0 : (camera?.bearing ?? 0)}
          lock2D={editing2D}
          defaultLayer="img"
          onClick={(lng, lat) => {
            if (mode === 'device' && placingId != null) {
              setDevicePosition(placingId, [roundCoord(lng), roundCoord(lat)])
            }
          }}
        >
          {editing2D ? (
            <>
              <SpatialEditor
                ref={editorRef}
                features={features}
                tool={tool}
                selectedId={selectedId}
                fallback={{ kind: newKind, ...defaultMeta(newKind) }}
                onFeatures={(next, commit, historyBase) => applyFeatures(next, commit, false, historyBase)}
                onSelect={(id) => {
                  setSelectedId(id)
                  if (id) setTool('select')
                }}
                onToolChange={setTool}
              />
              {showRefDevices && <ReferenceDevicesLayer devices={devices.data ?? []} draft={draft} />}
            </>
          ) : mode === 'zone' && preview3D ? (
            <>
              <SpatialLayer
                features={features}
                overlay={spatialQ.data?.overlay}
                selectedId={selectedId}
                onFeatureClick={(f) => setSelectedId(f.id)}
              />
              {showRefDevices && <ReferenceDevicesLayer devices={devices.data ?? []} draft={draft} />}
            </>
          ) : (
            <DeviceLayer
              features={features}
              overlay={spatialQ.data?.overlay}
              devices={devices.data ?? []}
              draft={draft}
              placingId={placingId}
              changedIds={changedIds}
              onMove={(sn, lng, lat) => setDevicePosition(sn, [roundCoord(lng), roundCoord(lat)])}
              ready={devices.isSuccess}
            />
          )}
        </GeoMap>
      </div>
    </div>
  )
}

export default SpatialPanel

function ZoneList({
  features,
  selectedId,
  onSelect,
  onPatch,
  onNameBlur,
  onRemove,
}: {
  features: readonly SpatialFeature[]
  selectedId: string | null
  onSelect: (id: string) => void
  onPatch: (id: string, patch: Partial<SpatialFeature['properties']>, coalesceKey?: string) => void
  onNameBlur: () => void
  onRemove: (id: string) => void
}) {
  if (!features.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="在地图上绘制围栏、建筑或地块分区" />
  }
  return (
    <ul className="m-0 list-none space-y-2 p-0">
      {features.map((feature) => {
        const p = feature.properties
        const rings = featureRings(feature)
        const areaText = formatArea(polygonAreaSqMeters(rings))
        return (
          <li
            key={feature.id}
            className={`rounded-md border p-2 ${feature.id === selectedId ? 'border-primary bg-primary-bg' : 'border-line'}`}
          >
            <div className="flex items-center gap-1">
              <Tooltip title="在地图上选中此要素">
                <button
                  type="button"
                  aria-label={`选中${p.name}`}
                  onClick={() => onSelect(feature.id)}
                  className="size-3 shrink-0 cursor-pointer rounded-full border-0 p-0"
                  style={{ background: SPATIAL_PALETTE[p.color]?.fill ?? SPATIAL_PALETTE.cyan.fill }}
                />
              </Tooltip>
              <Input
                size="small"
                value={p.name}
                maxLength={40}
                aria-label="名称"
                onFocus={() => onSelect(feature.id)}
                onBlur={onNameBlur}
                onChange={(event) => onPatch(feature.id, { name: event.target.value }, `name:${feature.id}`)}
              />
              <Button
                type="text"
                size="small"
                danger
                aria-label={`删除${p.name}`}
                icon={<DeleteOutlined />}
                onClick={() => onRemove(feature.id)}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Segmented
                size="small"
                value={p.kind}
                onChange={(value) => {
                  const kind = value as SpatialKind
                  const def = defaultMeta(kind)
                  onSelect(feature.id)
                  onPatch(feature.id, {
                    kind,
                    height: def.height,
                    baseHeight: def.baseHeight,
                    color: def.color,
                  })
                }}
                options={[
                  { label: '围栏', value: 'fence' },
                  { label: '建筑', value: 'building' },
                  { label: '分区', value: 'area' },
                ]}
              />
              {p.kind !== 'area' && (
                <InputNumber
                  size="small"
                  min={p.kind === 'building' ? 2 : 1}
                  max={p.kind === 'building' ? 150 : 30}
                  step={p.kind === 'building' ? 1 : 0.5}
                  value={p.height}
                  addonAfter="m"
                  className="w-24"
                  aria-label="高度"
                  onFocus={() => onSelect(feature.id)}
                  onChange={(v) => {
                    if (typeof v === 'number') {
                      const nextH = clampSpatialHeight(p.kind, v)
                      const nextBase = clampSpatialBaseHeight(p.kind, nextH, p.baseHeight)
                      onPatch(feature.id, { height: nextH, baseHeight: nextBase })
                    }
                  }}
                />
              )}
              {p.kind === 'building' && (
                <Tooltip title="底座抬升高度 (米)，用于架空层/屋顶附属体">
                  <InputNumber
                    size="small"
                    min={0}
                    max={Math.max(0, round1(p.height - 0.5))}
                    step={0.5}
                    value={p.baseHeight ?? 0}
                    prefix="底"
                    addonAfter="m"
                    className="w-24"
                    aria-label="底座高度"
                    onFocus={() => onSelect(feature.id)}
                    onChange={(v) => {
                      if (typeof v === 'number') {
                        const nextBase = clampSpatialBaseHeight(p.kind, p.height, v)
                        onPatch(feature.id, { baseHeight: nextBase })
                      }
                    }}
                  />
                </Tooltip>
              )}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              {SPATIAL_COLORS.map((key: SpatialColorKey) => (
                <button
                  key={key}
                  type="button"
                  title={SPATIAL_PALETTE[key].label}
                  aria-label={`颜色 ${SPATIAL_PALETTE[key].label}`}
                  aria-pressed={p.color === key}
                  onClick={() => {
                    onSelect(feature.id)
                    onPatch(feature.id, { color: key })
                  }}
                  className="size-5 cursor-pointer rounded-full border-2 border-white"
                  style={{
                    background: SPATIAL_PALETTE[key].fill,
                    boxShadow: p.color === key ? `0 0 0 2px ${SPATIAL_PALETTE[key].line}` : '0 0 0 1px #cbd5e1',
                  }}
                />
              ))}
              <span className="ml-auto text-fg-tertiary text-xs" title="地表投影面积">
                {areaText}
              </span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function DeviceList({
  loading,
  error,
  unlocated,
  placed,
  changedIds,
  placingId,
  zoneDirty,
  onPlace,
  onClear,
}: {
  loading: boolean
  error: unknown
  unlocated: SiteDevice[]
  placed: SiteDevice[]
  changedIds: Set<string>
  placingId: string | null
  zoneDirty: boolean
  onPlace: (sn: string | null) => void
  onClear: (sn: string) => void
}) {
  if (loading) return <Spin className="block py-8" />
  if (error) {
    return <Alert type="error" showIcon title={error instanceof Error ? error.message : '园区设备加载失败'} />
  }
  return (
    <div className="space-y-3">
      <Alert
        type="info"
        showIcon
        title="点击「放到地图」或直接拖动地图上的设备图标即可定位，支持清除错误坐标，统一点击右上角保存。"
      />
      {zoneDirty ? <p className="m-0 text-fg-tertiary text-xs">空间要素还有未保存的修改，地图上是当前草稿。</p> : null}
      {placingId != null ? <p className="m-0 text-primary text-xs">在地图上点击，放下这台设备。</p> : null}
      <DeviceGroup
        icon={<EnvironmentOutlined />}
        title={`未定位 (${unlocated.length})`}
        devices={unlocated}
        changedIds={changedIds}
        placingId={placingId}
        onPlace={onPlace}
      />
      <DeviceGroup
        icon={<AimOutlined />}
        title={`已在地图上 (${placed.length})`}
        devices={placed}
        placed
        changedIds={changedIds}
        placingId={placingId}
        onPlace={onPlace}
        onClear={onClear}
      />
    </div>
  )
}

function DeviceGroup({
  icon,
  title,
  devices,
  placed = false,
  changedIds,
  placingId,
  onPlace,
  onClear,
}: {
  icon: ReactNode
  title: string
  devices: SiteDevice[]
  placed?: boolean
  changedIds: Set<string>
  placingId: string | null
  onPlace: (sn: string | null) => void
  onClear?: (sn: string) => void
}) {
  return (
    <section>
      <div className="mb-1 flex items-center gap-1.5 font-medium text-sm">
        {icon}
        {title}
      </div>
      {devices.length ? (
        <ul className="m-0 list-none space-y-1 p-0">
          {devices.map((device) => (
            <li key={device.deviceSn} className="flex items-center gap-1.5 py-1">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{device.name}</div>
                <div className="truncate font-mono text-fg-tertiary text-xs">{device.deviceSn}</div>
              </div>
              {changedIds.has(device.deviceSn) ? <span className="text-primary text-xs">未保存</span> : null}
              {placingId == null ? (
                <>
                  <Button
                    type="link"
                    size="small"
                    className="px-0"
                    icon={placed ? <AimOutlined /> : <EnvironmentOutlined />}
                    onClick={() => onPlace(device.deviceSn)}
                  >
                    {placed ? '落点' : '放到地图'}
                  </Button>
                  {placed && onClear && (
                    <Tooltip title="清除地图定位">
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<CloseOutlined />}
                        aria-label={`清除${device.name}定位`}
                        onClick={() => onClear(device.deviceSn)}
                      />
                    </Tooltip>
                  )}
                </>
              ) : placingId === device.deviceSn ? (
                <Button
                  type="link"
                  size="small"
                  className="px-0"
                  icon={<CloseOutlined />}
                  onClick={() => onPlace(null)}
                >
                  取消
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-fg-tertiary text-xs">无</div>
      )}
    </section>
  )
}

/** 编辑空间时叠加的只读设备点参照层 (不拦截绘制指针事件) */
function ReferenceDevicesLayer({ devices, draft }: { devices: SiteDevice[]; draft: Map<string, LngLat | null> }) {
  const types = useDeviceTypes()
  return devices.map((device) => {
    const at = draft.get(device.deviceSn)
    if (at == null) return null
    const type = device.deviceTypeId == null ? undefined : types.byId.get(device.deviceTypeId)
    const kind = deviceGlyphKind(type?.name)
    return (
      <MapMarker
        key={`ref-${device.deviceSn}`}
        position={at}
        interactive={false}
        opacity={0.65}
        zIndex={5}
        icon={deviceMarkerIcon({
          name: device.name,
          online: device.online,
          alarms: 0,
          kind,
          iconUrl: type?.iconUrl || undefined,
          theme: 'light',
        })}
        title={deviceMarkerTitle({ name: device.name, online: device.online, alarms: 0, kind })}
      />
    )
  })
}

function DeviceLayer({
  features,
  overlay,
  devices,
  draft,
  placingId,
  changedIds,
  onMove,
  ready,
}: {
  features: readonly SpatialFeature[]
  overlay?: SpatialOverlay | null
  devices: SiteDevice[]
  draft: Map<string, LngLat | null>
  placingId: string | null
  changedIds: Set<string>
  onMove: (sn: string, lng: number, lat: number) => void
  ready: boolean
}) {
  const types = useDeviceTypes()
  const points: LngLat[] = [
    ...spatialFeaturesCoords(features),
    ...devices.flatMap((device) => {
      const at = draft.get(device.deviceSn)
      return at ? [at] : []
    }),
  ]
  return (
    <>
      <SpatialLayer features={features} overlay={overlay} />
      {devices.map((device) => {
        const at = draft.get(device.deviceSn)
        if (at == null) return null
        const type = device.deviceTypeId == null ? undefined : types.byId.get(device.deviceTypeId)
        const kind = deviceGlyphKind(type?.name)
        const selected = placingId === device.deviceSn
        return (
          <MapMarker
            key={device.deviceSn}
            position={at}
            draggable
            zIndex={selected || changedIds.has(device.deviceSn) ? 1000 : 100}
            icon={deviceMarkerIcon({
              name: device.name,
              online: device.online,
              alarms: 0,
              kind,
              iconUrl: type?.iconUrl || undefined,
              selected,
              theme: 'light',
            })}
            title={deviceMarkerTitle({ name: device.name, online: device.online, alarms: 0, kind })}
            onDragEnd={(lng, lat) => onMove(device.deviceSn, lng, lat)}
          />
        )
      })}
      <FitOnce points={points} ready={ready} />
    </>
  )
}

/** 设备加载完再框一次视野，拖动设备时不再打断 */
function FitOnce({ points, ready }: { points: LngLat[]; ready: boolean }) {
  const map = useMap()
  const done = useRef(false)
  const getPoints = useEffectEvent(() => points)
  useEffect(() => {
    if (!ready || done.current) return
    done.current = true
    fitCoords(map, getPoints())
  }, [map, ready])
  return null
}

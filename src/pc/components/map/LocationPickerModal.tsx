import { GeoMap, type LngLat, MapMarker, pickMarkerIcon, useOptionalMap } from '@shared/map'
import { Button, Modal, Select, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { isValidLngLat, type PlaceResult, searchPlace } from '@/lib/tianditu'
import { LngLatInputs } from './LngLatInputs'

const pickIcon = pickMarkerIcon()

function FlyTo({ point }: { point: LngLat | null }) {
  const map = useOptionalMap()
  useEffect(() => {
    if (point && map) {
      map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 16), duration: 600 })
    }
  }, [point, map])
  return null
}

/** 地图选点弹窗 (按需懒加载，避免表单页首屏就打包 maplibre-gl；地名搜索走代理层服务端 Key，与浏览器瓦片 Key 解耦) */
export default function LocationPickerModal({
  open,
  value,
  onOk,
  onCancel,
}: {
  open: boolean
  value: LngLat | null
  onOk: (v: LngLat | null) => void
  onCancel: () => void
}) {
  const [point, setPoint] = useState<LngLat | null>(value)
  const [results, setResults] = useState<PlaceResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (open) {
      setPoint(value)
      setSearchError(false)
    } else {
      window.clearTimeout(timer.current)
      abort.current?.abort()
    }
  }, [open, value])

  useEffect(() => {
    return () => {
      window.clearTimeout(timer.current)
      abort.current?.abort()
    }
  }, [])

  const search = (kw: string) => {
    window.clearTimeout(timer.current)
    abort.current?.abort()
    setSearchError(false)
    if (!kw.trim()) {
      setResults([])
      setSearching(false)
      return
    }
    timer.current = window.setTimeout(async () => {
      const ctrl = new AbortController()
      abort.current = ctrl
      setSearching(true)
      try {
        setResults(await searchPlace(kw.trim(), ctrl.signal))
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setResults([])
        setSearchError(true)
      } finally {
        if (abort.current === ctrl) setSearching(false)
      }
    }, 400)
  }

  return (
    <Modal
      open={open}
      title="地图选点"
      width={820}
      onCancel={onCancel}
      onOk={() => onOk(point)}
      okText="确定"
      destroyOnHidden
    >
      <Select
        showSearch
        className="mb-3 w-full"
        placeholder="搜索地名、地址 (支持回车或模糊搜索)"
        filterOption={false}
        onSearch={search}
        loading={searching}
        notFoundContent={searching ? '搜索中…' : searchError ? '地名搜索暂不可用，请直接在地图点击落点' : null}
        options={results.map((r, i) => ({ value: i, label: `${r.name}${r.address ? `  ·  ${r.address}` : ''}` }))}
        onSelect={(i: number) => setPoint([results[i].longitude, results[i].latitude])}
      />
      <GeoMap
        height="clamp(200px, calc(100dvh - 268px), 420px)"
        center={point ?? undefined}
        zoom={point ? 16 : 4}
        defaultLayer="img"
        lock2D
        onClick={(lng, lat) => {
          if (isValidLngLat(lng, lat)) setPoint([Number(lng.toFixed(6)), Number(lat.toFixed(6))])
        }}
      >
        {point && <MapMarker position={point} icon={pickIcon} interactive={false} />}
        <FlyTo point={point} />
      </GeoMap>
      <div className="mt-3 flex items-center gap-2">
        <Typography.Text type="secondary">点击地图落点，或直接输入：</Typography.Text>
        <LngLatInputs value={point} onChange={setPoint} />
        {point && (
          <Button type="link" onClick={() => setPoint(null)}>
            清除
          </Button>
        )}
      </div>
    </Modal>
  )
}

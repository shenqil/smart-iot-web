import type { LngLat } from '@shared/map'
import { InputNumber, Space } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { isValidLngLat } from '@/lib/tianditu'

/** 经度 / 纬度手输控件 (表单值：[经度, 纬度]，空或半填时通知父级 null 并标记半填警告) */
export function LngLatInputs({ value, onChange }: { value: LngLat | null; onChange: (v: LngLat | null) => void }) {
  const [lng, setLng] = useState<number | null>(value?.[0] ?? null)
  const [lat, setLat] = useState<number | null>(value?.[1] ?? null)
  const selfEmittedNullRef = useRef(false)

  useEffect(() => {
    if (value == null && selfEmittedNullRef.current) {
      selfEmittedNullRef.current = false
      return
    }
    selfEmittedNullRef.current = false
    setLng(value?.[0] ?? null)
    setLat(value?.[1] ?? null)
  }, [value])

  const emit = (a: number | null, b: number | null) => {
    if (isValidLngLat(a, b)) {
      selfEmittedNullRef.current = false
      onChange([a as number, b as number])
      return
    }
    if (a == null && b == null) {
      selfEmittedNullRef.current = false
      onChange(null)
      return
    }
    // 仅清空其中一格时立即通知父级为 null，避免提交时静默保留旧坐标，同时保留另一格本地输入方便继续填写
    if (value != null) {
      selfEmittedNullRef.current = true
      onChange(null)
    }
  }

  const partial = (lng == null) !== (lat == null)

  return (
    <span className="inline-flex flex-col gap-1">
      <Space.Compact>
        <InputNumber
          placeholder="经度"
          min={-180}
          max={180}
          precision={6}
          status={partial && lng == null ? 'warning' : undefined}
          className="w-36"
          value={lng}
          onChange={(v) => {
            setLng(v)
            emit(v, lat)
          }}
        />
        <InputNumber
          placeholder="纬度"
          min={-90}
          max={90}
          precision={6}
          status={partial && lat == null ? 'warning' : undefined}
          className="w-36"
          value={lat}
          onChange={(v) => {
            setLat(v)
            emit(lng, v)
          }}
        />
      </Space.Compact>
      {partial && <span className="text-amber-600 text-xs">请同时填写经纬度，或两格均清空</span>}
    </span>
  )
}

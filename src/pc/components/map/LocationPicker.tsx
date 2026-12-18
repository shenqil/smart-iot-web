import { AimOutlined, EnvironmentOutlined } from '@ant-design/icons'
import type { LngLat } from '@shared/map'
import { Button, Space } from 'antd'
import { lazy, Suspense, useState } from 'react'
import { LngLatInputs } from './LngLatInputs'

const LocationPickerModal = lazy(() => import('./LocationPickerModal'))

export interface LocationPickerProps {
  value?: LngLat | null
  onChange?: (v: LngLat | null) => void
  /** 在地图选点弹窗中确定位置后回调 (手输经纬度不触发)，用于逆地理编码回填地址 */
  onPicked?: (v: LngLat) => void
}

/** 位置表单控件：手输经纬度 + 地图选点 (弹窗首次打开时才加载地图引擎)；坐标为 WGS84，请勿粘贴高德 / 百度坐标 */
export function LocationPicker({ value = null, onChange, onPicked }: LocationPickerProps) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  return (
    <div>
      <Space wrap>
        <LngLatInputs value={value} onChange={(v) => onChange?.(v)} />
        <Button
          icon={<AimOutlined />}
          onClick={() => {
            setMounted(true)
            setOpen(true)
          }}
        >
          地图选点
        </Button>
      </Space>
      <div className="mt-1 text-fg-tertiary text-xs">
        <EnvironmentOutlined /> 坐标系 WGS84 (天地图)，请勿直接粘贴高德 / 百度坐标
      </div>
      {mounted && (
        <Suspense fallback={null}>
          <LocationPickerModal
            open={open}
            value={value}
            onCancel={() => setOpen(false)}
            onOk={(v) => {
              onChange?.(v)
              setOpen(false)
              if (v) onPicked?.(v)
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

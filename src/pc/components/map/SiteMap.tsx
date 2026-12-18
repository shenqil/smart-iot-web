import { FitBounds, GeoMap, type LngLat, MapLegend, MapMarker, siteMarkerIcon, siteMarkerTitle } from '@shared/map'
import { Tag } from 'antd'
import { Link } from 'react-router'
import { joinAddress } from '@/lib/address'

export interface SiteMapPoint {
  id: number
  name: string
  status: string
  longitude: number | null
  latitude: number | null
  province?: string
  city?: string
  district?: string
  address?: string
}

/** 园区状态：方牌颜色见 shared/map/markers.css，弹窗里同时显示文字标签 */
const STATUS_STYLE: Record<string, { label: string; tag: string }> = {
  active: { label: '运营中', tag: 'success' },
  under_construction: { label: '建设中', tag: 'warning' },
  inactive: { label: '停用', tag: 'default' },
}

type Located = SiteMapPoint & { longitude: number; latitude: number }
const isLocated = (s: SiteMapPoint): s is Located => s.longitude != null && s.latitude != null

/** 园区分布：标点弹出名称、状态、地址与"进入详情"；未定位的园区不在地图上显示，地图下方提示数量 */
export function SiteMap({
  sites,
  height = 320,
  detailPath,
}: {
  sites: SiteMapPoint[]
  height?: number | string
  /** 园区详情地址；不传则弹窗不显示"进入详情" */
  detailPath?: (id: number) => string
}) {
  const located = sites.filter(isLocated)
  const unlocated = sites.length - located.length
  const points: LngLat[] = located.map((s) => [s.longitude, s.latitude])
  return (
    <div>
      <div className="relative isolate">
        <GeoMap height={height}>
          {located.map((s) => {
            const st = STATUS_STYLE[s.status] ?? STATUS_STYLE.inactive
            return (
              <MapMarker
                key={s.id}
                position={[s.longitude, s.latitude]}
                icon={siteMarkerIcon({ name: s.name, status: s.status, theme: 'light' })}
                title={siteMarkerTitle(s)}
                popup={
                  <div className="min-w-44">
                    <div className="mb-1 flex items-center gap-2 font-medium">
                      {s.name}
                      <Tag color={st.tag} className="m-0">
                        {st.label}
                      </Tag>
                    </div>
                    <div className="text-fg-secondary text-xs">{joinAddress(s) || '未填写地址'}</div>
                    {detailPath && (
                      <Link to={detailPath(s.id)} className="mt-2 inline-block">
                        进入详情 ›
                      </Link>
                    )}
                  </div>
                }
              />
            )
          })}
          <FitBounds points={points} padding={{ top: 84, right: 40, bottom: 24, left: 40 }} maxZoom={13} />
        </GeoMap>
        {located.length > 1 && (
          <MapLegend theme="light" items={['site']} className="pointer-events-none absolute bottom-2 left-2 z-[10]" />
        )}
      </div>
      {unlocated > 0 && (
        <div className="mt-2 text-fg-tertiary text-xs">
          {unlocated} 个园区未定位，不在地图上显示 (编辑园区时可地图选点)
        </div>
      )}
    </div>
  )
}

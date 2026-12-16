import { appSitesQuery, ipWeatherQuery, weatherQuery } from '@shared/api/site'
import { useQuery } from '@tanstack/react-query'
import { useCompanyId } from '@/hooks/session'
import { Icon } from '../../ui'

type WeatherKind = 'sunny' | 'partly' | 'cloudy' | 'rain' | 'thunder' | 'snow' | 'fog'

function weatherKindOf(text: string): WeatherKind {
  if (/雷/.test(text)) return 'thunder'
  if (/雪|冰雹/.test(text)) return 'snow'
  if (/雨/.test(text)) return 'rain'
  if (/雾|霾|沙|尘/.test(text)) return 'fog'
  if (/多云/.test(text)) return 'partly'
  if (/阴/.test(text)) return 'cloudy'
  return 'sunny'
}

const TILE_BG: Record<WeatherKind, string> = {
  sunny: 'linear-gradient(150deg, #ffbe4d, #f5821f)',
  partly: 'linear-gradient(150deg, #56c2f6, #1f8ad8)',
  cloudy: 'linear-gradient(150deg, #7fb3c8, #4d7f96)',
  rain: 'linear-gradient(150deg, #4fa8e8, #2266b8)',
  thunder: 'linear-gradient(150deg, #7d6be0, #4b38a8)',
  snow: 'linear-gradient(150deg, #8fd3f4, #4f9ec4)',
  fog: 'linear-gradient(150deg, #9fb4ae, #68807a)',
}

function WeatherGlyph({ kind }: { kind: WeatherKind }) {
  switch (kind) {
    case 'sunny':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      )
    case 'partly':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M17.66 6.34l1.41-1.41" />
          <path d="M15.9 10a4 4 0 0 0-7.5-1.2" />
          <path d="M7 19h10a4 4 0 0 0 .6-7.95A5 5 0 0 0 7.9 9.5 3.5 3.5 0 0 0 7 19Z" />
        </svg>
      )
    case 'rain':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 15h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.8 3.5 3.5 0 0 0 6.5 15Z" />
          <path d="M8 18.5 7 21M12 18.5 11 21M16 18.5 15 21" />
        </svg>
      )
    case 'thunder':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 15h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.8 3.5 3.5 0 0 0 6.5 15Z" />
          <path d="m13 15-2 4h3l-2 4" />
        </svg>
      )
    case 'snow':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 15h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.8 3.5 3.5 0 0 0 6.5 15Z" />
          <path d="M8 19h.01M12 20h.01M16 19h.01" />
        </svg>
      )
    case 'fog':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 13h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 4.8 3.5 3.5 0 0 0 6.5 13Z" />
          <path d="M5 17h14M7 20.5h10" />
        </svg>
      )
    default:
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 17h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 8.8 3.5 3.5 0 0 0 6.5 17Z" />
        </svg>
      )
  }
}

function isValidWeather(data: { weather?: unknown; temperature?: unknown } | null | undefined): boolean {
  return Boolean(data && typeof data.weather === 'string' && data.weather.trim() && Number.isFinite(data.temperature))
}

export function WeatherSection() {
  const cid = useCompanyId()
  const ipWeather = useQuery(ipWeatherQuery())
  const sites = useQuery(appSitesQuery(cid))

  const fallbackSite = sites.data?.find(
    (s) =>
      s.latitude != null &&
      s.longitude != null &&
      Number.isFinite(s.latitude) &&
      Number.isFinite(s.longitude) &&
      (s.latitude !== 0 || s.longitude !== 0),
  )

  const ipData = ipWeather.isSuccess && isValidWeather(ipWeather.data) ? ipWeather.data : null
  const shouldFetchSiteWeather = !ipWeather.isPending && !ipData && Boolean(fallbackSite)
  const siteWeather = useQuery({
    ...weatherQuery(fallbackSite?.latitude ?? 0, fallbackSite?.longitude ?? 0),
    enabled: shouldFetchSiteWeather,
  })

  const siteData =
    shouldFetchSiteWeather && siteWeather.isSuccess && isValidWeather(siteWeather.data) ? siteWeather.data : null
  const data = ipData ?? siteData
  if (!data) return null

  const kind = weatherKindOf(data.weather)
  const region =
    [data.city, data.district].filter(Boolean).join(' · ') || data.province || fallbackSite?.name || '当前位置'
  const wind = [data.windDirection, data.windPower].filter(Boolean).join(' ')
  const temp = Math.round(data.temperature)

  return (
    <section className={`lg-card lg-weather-card lg-weather-${kind}`} aria-label="实时天气">
      <div className="lg-weather-main">
        <span className="lg-tile lg-weather-tile" style={{ background: TILE_BG[kind] }}>
          <WeatherGlyph kind={kind} />
        </span>
        <div className="lg-weather-temp-wrap">
          <div className="lg-weather-temp-row">
            <span className="lg-weather-temp">{temp}</span>
            <span className="lg-weather-unit">℃</span>
            <span className="lg-weather-desc">{data.weather}</span>
          </div>
          <div className="lg-weather-meta">
            <span>湿度 {Math.round(data.humidity)}%</span>
            {wind && (
              <>
                <span aria-hidden="true">·</span>
                <span>{wind}</span>
              </>
            )}
          </div>
        </div>
        <div className="lg-weather-place">
          <span className="lg-weather-loc">
            <Icon name="pin" size={13} />
            <span className="lg-ellipsis">{region}</span>
          </span>
          {data.updateTime && (
            <span className="lg-weather-time">
              {data.stale ? '缓存 · ' : ''}
              {data.updateTime.slice(-5)} 更新
            </span>
          )}
        </div>
      </div>
    </section>
  )
}

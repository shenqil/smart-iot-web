import { cameraLiveQuery, controlPTZ } from '@shared/api/camera'
import type { AppDevice } from '@shared/api/device'
import { usePtzControl } from '@shared/hooks/usePtzControl'
import { useQuery } from '@tanstack/react-query'
import type { EZUIKitPlayer } from 'ezuikit-js'
import { useEffect, useId, useRef, useState } from 'react'
import { useCompanyId } from '@/hooks/session'
import { Card, Failure, Icon, Loading, showFailure, useVisible } from '../ui'

export default function VideoPanel({ device, preview = false }: { device: AppDevice; preview?: boolean }) {
  const cid = useCompanyId()
  const visible = useVisible()
  const q = useQuery({ ...cameraLiveQuery(cid, device.deviceSn), enabled: visible })
  const live = q.data
  const showPtz = !preview && live?.provider === 'ezviz' && (live.ptz || live.zoom)

  return (
    <div>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <Failure error={q.error} retry={() => void q.refetch()} />
      ) : (
        live && (
          <>
            <div className="lg-video-box" style={preview ? undefined : { marginBottom: 14 }}>
              {visible ? (
                live.provider === 'ezviz' ? (
                  <Ezviz url={live.url} token={live.accessToken ?? ''} />
                ) : (
                  <video
                    src={live.url}
                    controls
                    autoPlay
                    muted
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onError={() => showFailure(new Error('直播地址无法播放，请检查浏览器是否支持该视频编码'))}
                  />
                )
              ) : (
                <div
                  style={{
                    height: '100%',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'rgba(255,255,255,0.75)',
                    fontSize: 13,
                  }}
                >
                  页面已隐藏，暂停视频取流
                </div>
              )}
            </div>
            {showPtz && <MobilePtzPad companyId={cid} deviceSn={device.deviceSn} ptz={live.ptz} zoom={live.zoom} />}
          </>
        )
      )}
    </div>
  )
}

function MobilePtzPad({
  companyId,
  deviceSn,
  ptz,
  zoom,
}: {
  companyId: number
  deviceSn: string
  ptz: boolean
  zoom: boolean
}) {
  const { active, locked, speed, setSpeed, bindDirection } = usePtzControl({
    companyId,
    deviceSn,
    control: controlPTZ,
    onError: (e) => showFailure(e),
  })

  const dirBtn = (dir: number, label: string, rotate: number) => (
    <button
      type="button"
      className={`lg-ptz-btn lg-glass${active === dir ? ' is-active' : ''}`}
      disabled={locked}
      aria-label={label}
      {...bindDirection(dir)}
    >
      <span style={{ transform: `rotate(${rotate}deg)`, display: 'grid', placeItems: 'center' }}>
        <Icon name="chevR" size={22} />
      </span>
    </button>
  )

  return (
    <Card
      title="云台控制"
      extra={
        <div className="lg-chips" style={{ marginBottom: 0 }}>
          {([0, 1, 2] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`lg-chip${speed === s ? ' active' : ''}`}
              style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
              onClick={() => setSpeed(s)}
            >
              {s === 0 ? '慢' : s === 1 ? '中' : '快'}
            </button>
          ))}
        </div>
      }
    >
      {ptz && (
        <div className="lg-ptz-pad">
          <span />
          {dirBtn(0, '向上', -90)}
          <span />
          {dirBtn(2, '向左', 180)}
          <span style={{ display: 'grid', placeItems: 'center', fontSize: 11, color: 'var(--lg-muted)' }}>按住</span>
          {dirBtn(3, '向右', 0)}
          <span />
          {dirBtn(1, '向下', 90)}
          <span />
        </div>
      )}
      {zoom && (
        <div className="lg-row" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button
            type="button"
            className={`lg-btn lg-btn-ghost lg-btn-sm${active === 8 ? ' lg-btn-primary' : ''}`}
            disabled={locked}
            {...bindDirection(8)}
          >
            <Icon name="plus" size={16} /> 放大
          </button>
          <button
            type="button"
            className={`lg-btn lg-btn-ghost lg-btn-sm${active === 9 ? ' lg-btn-primary' : ''}`}
            disabled={locked}
            {...bindDirection(9)}
          >
            <Icon name="minus" size={16} /> 缩小
          </button>
        </div>
      )}
    </Card>
  )
}

function Ezviz({ url, token }: { url: string; token: string }) {
  const id = `mobile-video-${useId().replace(/[^\w-]/g, '')}`
  const ref = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let dead = false
    let player: EZUIKitPlayer | undefined
    const box = ref.current
    if (!box) return
    const observer = new ResizeObserver(() => {
      const w = box.clientWidth
      if (w) player?.resize(w, (w * 9) / 16)
    })
    void import('ezuikit-js')
      .then(({ EZUIKitPlayer }) => {
        if (dead) return
        player = new EZUIKitPlayer({
          id,
          url,
          accessToken: token,
          width: box.clientWidth,
          height: (box.clientWidth * 9) / 16,
          template: 'mobileLive',
          audio: false,
          language: 'zh',
          handleError: (e) => {
            if (!dead) setError(e?.msg || '播放失败')
          },
        })
        observer.observe(box)
      })
      .catch(() => !dead && setError('播放器加载失败'))
    return () => {
      dead = true
      observer.disconnect()
      try {
        Promise.resolve(player?.destroy()).catch(() => {})
      } catch {
        /* SDK teardown */
      }
    }
  }, [id, url, token])

  return (
    <div ref={ref} style={{ width: '100%', height: '100%' }}>
      <div id={id} />
      {error && (
        <div role="alert" style={{ padding: 12, color: '#fca5a5', fontSize: 13, textAlign: 'center' }}>
          {error}
        </div>
      )}
    </div>
  )
}

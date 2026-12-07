import { cameraLiveQuery } from '@shared/api/camera'
import type { AppDevice } from '@shared/api/device'
import { useQuery } from '@tanstack/react-query'
import type { EZUIKitPlayer } from 'ezuikit-js'
import { useEffect, useId, useRef, useState } from 'react'
import { useCompanyId } from '@/hooks/session'
import { Failure, Loading, showFailure, useVisible } from '../ui'

export default function VideoPanel({ device }: { device: AppDevice }) {
  const cid = useCompanyId(),
    visible = useVisible(),
    q = useQuery({ ...cameraLiveQuery(cid, device.id), enabled: visible })
  return (
    <div className="h5-monitor">
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <Failure
          error={q.error}
          retry={() => {
            void q.refetch()
          }}
        />
      ) : (
        q.data && (
          <div className="h5-video">
            {visible ? (
              q.data.provider === 'ezviz' ? (
                <Ezviz url={q.data.url} token={q.data.accessToken ?? ''} />
              ) : (
                <video
                  src={q.data.url}
                  controls
                  autoPlay
                  muted
                  playsInline
                  onError={() => showFailure(new Error('直播地址无法播放，请检查浏览器是否支持该视频编码'))}
                />
              )
            ) : (
              <p>页面已隐藏，暂停视频取流</p>
            )}
          </div>
        )
      )}
    </div>
  )
}

function Ezviz({ url, token }: { url: string; token: string }) {
  const id = `mobile-video-${useId().replace(/[^\w-]/g, '')}`,
    ref = useRef<HTMLDivElement>(null),
    [error, setError] = useState('')
  useEffect(() => {
    let dead = false,
      player: EZUIKitPlayer | undefined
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
    <div ref={ref}>
      <div id={id} />
      {error && (
        <p role="alert" className="h5-warning">
          {error}
        </p>
      )}
    </div>
  )
}
